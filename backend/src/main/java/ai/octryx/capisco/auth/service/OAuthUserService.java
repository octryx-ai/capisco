package ai.octryx.capisco.auth.service;

import ai.octryx.capisco.auth.data.OAuthProvider;
import ai.octryx.capisco.config.DataLoader;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * The account of a person signing in through an identity provider, linked by provider and subject only, with USER plus
 * ADMIN while a provider group is in {@code app.oauth.admin-groups}. New accounts are created only for a verified
 * e-mail of the provider's allowedEmailDomains (none by default).
 */
@Service
public class OAuthUserService {
    private static final Logger logger = LoggerFactory.getLogger(OAuthUserService.class);

    /** Prefix of {@link User#getLoginProvider()} for accounts of an identity provider. */
    public static final String PROVIDER_PREFIX = "oauth:";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final GroupRepository groupRepository;

    public OAuthUserService(UserRepository userRepository, PasswordEncoder passwordEncoder,
                            GroupRepository groupRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.groupRepository = groupRepository;
    }

    /** A sign-in that must not proceed; the message is meant for the person signing in. */
    public static class OAuthAccountConflictException extends RuntimeException {
        public OAuthAccountConflictException(String message) {
            super(message);
        }
    }

    /** A sign-in the provider settings do not admit (domain, unverified e-mail); the message is for the person. */
    public static class OAuthAccessDeniedException extends RuntimeException {
        public OAuthAccessDeniedException(String message) {
            super(message);
        }
    }

    /**
     * The verified e-mail when the provider admits it: email_verified must be true and its domain in
     * allowedEmailDomains. Throws when the provider restricts domains and the address does not qualify.
     */
    static String admittedEmail(Map<String, Object> claims, OAuthProvider provider) {
        Set<String> domains = normalisedDomains(provider);
        if (domains.isEmpty()) {
            throw new OAuthAccessDeniedException("This identity provider admits no new accounts."
                    + " An administrator has to allow your e-mail domain first.");
        }
        String email = text(claims.get("email"));
        if (email == null || !isVerified(claims.get("email_verified"))) {
            throw new OAuthAccessDeniedException("The identity provider did not confirm a verified e-mail address.");
        }
        int at = email.lastIndexOf('@');
        String domain = at < 0 ? "" : email.substring(at + 1).toLowerCase(Locale.ROOT);
        if (!domains.contains(domain)) {
            throw new OAuthAccessDeniedException("Accounts of the e-mail domain '" + domain + "' are not admitted.");
        }
        return email;
    }

    static Set<String> normalisedDomains(OAuthProvider provider) {
        if (provider.getAllowedEmailDomains() == null) {
            return Set.of();
        }
        return provider.getAllowedEmailDomains().stream()
                .filter(Objects::nonNull)
                .map(d -> d.trim().toLowerCase(Locale.ROOT).replaceFirst("^@", ""))
                .filter(d -> !d.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    private static boolean isVerified(Object value) {
        return Boolean.TRUE.equals(value) || "true".equals(value);
    }

    /**
     * Identity-provider group names that grant ADMIN ({@code app.oauth.admin-groups}, comma separated, exact names
     * compared without case). Empty by default, so no group grants ADMIN unless the operator names it.
     */
    private Set<String> adminGroups = Set.of();

    @Value("${app.oauth.admin-groups:}")
    void setAdminGroups(String configured) {
        this.adminGroups = parseAdminGroups(configured);
    }

    static Set<String> parseAdminGroups(String configured) {
        if (configured == null || configured.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(configured.split(","))
                .map(String::trim)
                .filter(name -> !name.isEmpty())
                .map(name -> name.toLowerCase(Locale.ROOT))
                .collect(Collectors.toUnmodifiableSet());
    }

    /** Whether one of the group names is a configured admin group (exact, case-insensitive). */
    static boolean grantsAdmin(Collection<String> groupNames, Set<String> adminGroups) {
        if (groupNames == null || adminGroups == null || adminGroups.isEmpty()) {
            return false;
        }
        return groupNames.stream()
                .filter(Objects::nonNull)
                .map(name -> name.trim().toLowerCase(Locale.ROOT))
                .anyMatch(adminGroups::contains);
    }

    /** The value of {@link User#getLoginProvider()} for accounts of {@code provider}. */
    public static String providerKey(OAuthProvider provider) {
        return PROVIDER_PREFIX + provider.getId();
    }

    /**
     * The account linked to (provider, sub), created on the first sign-in; refused with
     * {@link OAuthAccountConflictException} when its name or address belongs to another account.
     */
    @Transactional
    public User findOrCreateOAuthUser(Map<String, Object> claims, OAuthProvider provider) {
        String subject = text(claims.get("sub"));
        if (subject == null) {
            throw new OAuthAccountConflictException("The identity provider did not identify the user (no subject).");
        }
        String key = providerKey(provider);
        Collection<String> providerGroups = providerGroups(claims);

        Optional<User> linked = userRepository.findByLoginProviderAndExternalId(key, subject);
        if (linked.isPresent()) {
            User user = linked.get();
            if (!user.isActive()) {
                throw new OAuthAccountConflictException("This account is deactivated.");
            }
            // Once domains are restricted, every sign-in has to meet them, not just the first.
            if (!normalisedDomains(provider).isEmpty()) {
                admittedEmail(claims, provider);
            }
            updateUserFromClaims(user, claims);
            applyRolesAndGroups(user, providerGroups);
            user.setLastLogin(LocalDateTime.now());
            logger.info("Signed in through identity provider '{}': {}", provider.getName(), user.getUsername());
            return userRepository.save(user);
        }

        // Nobody gets an account unless the provider admits the verified address (checked before any name lookup).
        String email = admittedEmail(claims, provider);
        String username = usernameOf(claims, provider, subject);
        if (username.equalsIgnoreCase(DataLoader.DEFAULT_USERNAME)) {
            throw new OAuthAccountConflictException("The name '" + username
                    + "' is reserved for the built-in administrator and cannot be used through single sign-on.");
        }
        if (userRepository.findByUsername(username).isPresent()) {
            throw new OAuthAccountConflictException("An account named '" + username
                    + "' already exists and is not linked to this identity provider."
                    + " An administrator has to link it first.");
        }
        if (Boolean.TRUE.equals(userRepository.existsByEmail(email))) {
            throw new OAuthAccountConflictException("An account with this e-mail address already exists and is"
                    + " not linked to this identity provider. An administrator has to link it first.");
        }

        User user = new User();
        user.setUsername(username);
        user.setEmail(email);
        user.setFirstName(Objects.toString(claims.get("given_name"), ""));
        user.setLastName(Objects.toString(claims.get("family_name"), ""));
        user.setExternalId(subject);
        user.setLoginProvider(key);
        user.setActive(true);
        user.setMustChangePassword(false);
        // Never usable for a password login: random and never told to anyone.
        user.setPassword(passwordEncoder.encode(UUID.randomUUID().toString()));
        user.setLastLogin(LocalDateTime.now());
        applyRolesAndGroups(user, providerGroups);
        User saved = userRepository.save(user);
        logger.info("Created account '{}' for identity provider '{}'", saved.getUsername(), provider.getName());
        return saved;
    }

    /** USER, plus ADMIN while a provider group is a configured admin group; matching groups as memberships. */
    private void applyRolesAndGroups(User user, Collection<String> providerGroups) {
        Set<String> roles = new HashSet<>();
        roles.add("USER");
        if (grantsAdmin(providerGroups, adminGroups)) {
            roles.add("ADMIN");
        }
        user.setRoles(roles);
        if (!providerGroups.isEmpty()) {
            List<Group> matching = groupRepository.findBySsoRoleInIgnoreCase(providerGroups);
            if (!matching.isEmpty()) {
                Set<Group> groups = new HashSet<>(user.getGroups() != null ? user.getGroups() : Set.of());
                groups.addAll(matching);
                user.setGroups(groups);
            }
        }
    }

    private String usernameOf(Map<String, Object> claims, OAuthProvider provider, String subject) {
        String configured = provider.getUsernameClaim();
        String name = configured != null && !configured.isBlank() ? text(claims.get(configured.trim())) : null;
        if (name == null) name = text(claims.get("preferred_username"));
        if (name == null) name = text(claims.get("email"));
        return name != null ? name : subject;
    }

    private static String text(Object value) {
        return value instanceof String s && !s.isBlank() ? s.trim() : null;
    }

    private void updateUserFromClaims(User user, Map<String, Object> claims) {
        // Only an address the provider verified replaces the stored one.
        String email = isVerified(claims.get("email_verified")) ? text(claims.get("email")) : null;
        if (email != null && !email.equalsIgnoreCase(Objects.toString(user.getEmail(), ""))
                && !Boolean.TRUE.equals(userRepository.existsByEmail(email))) {
            user.setEmail(email);
        }
        if (claims.get("given_name") instanceof String given) {
            user.setFirstName(given);
        }
        if (claims.get("family_name") instanceof String family) {
            user.setLastName(family);
        }
        // The username is never changed: it is how the account is known in the application.
    }

    /** Group and role names the provider sends (groups, roles, realm_access.roles, resource_access.*.roles). */
    @SuppressWarnings("unchecked")
    static List<String> providerGroups(Map<String, Object> claims) {
        List<String> names = new ArrayList<>();
        addNames(names, claims.get("groups"));
        addNames(names, claims.get("roles"));
        if (claims.get("realm_access") instanceof Map<?, ?> realm) {
            addNames(names, realm.get("roles"));
        }
        if (claims.get("resource_access") instanceof Map<?, ?> resources) {
            for (Object resource : resources.values()) {
                if (resource instanceof Map<?, ?> r) {
                    addNames(names, r.get("roles"));
                }
            }
        }
        return names;
    }

    private static void addNames(List<String> names, Object value) {
        if (value instanceof Collection<?> list) {
            for (Object o : list) {
                if (o instanceof String s && !s.isBlank()) {
                    names.add(s.trim());
                }
            }
        }
    }
}
