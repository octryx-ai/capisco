package ai.octryx.capisco.auth.trusted;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.dao.DataIntegrityViolationException;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * The local user behind a proxy-authenticated name; roles follow the proxy's groups on every request (only changes are written).
 */
@Service
public class TrustedHeaderUserService {

    private static final Logger logger = LoggerFactory.getLogger(TrustedHeaderUserService.class);
    static final String LOGIN_PROVIDER = "trusted-header";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final TrustedHeaderSettings settings;
    private final GroupRepository groupRepository;

    public TrustedHeaderUserService(UserRepository userRepository, PasswordEncoder passwordEncoder,
                                    TrustedHeaderSettings settings, GroupRepository groupRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.settings = settings;
        this.groupRepository = groupRepository;
    }

    /**
     * Empty when the name is unusable, the groups grant no role, or the user is deactivated.
     * Not one transaction: concurrent first requests race to create the user, the losers read the winner's row.
     */
    public Optional<User> resolve(String username, String groups) {
        String name = username == null ? "" : username.trim();
        if (name.isEmpty() || name.length() > 50) {
            return Optional.empty();
        }
        Set<String> roles = settings.rolesFor(groups);
        if (roles.isEmpty()) {
            logger.info("Trusted-header user '{}' has no group mapped to a role ({}) - no access", name, groups);
            return Optional.empty();
        }
        // With group sync the groups are compared, so they must be loaded.
        User user = (settings.groupSync() ? userRepository.findWithGroupsByUsername(name)
                : userRepository.findByUsername(name)).orElseGet(() -> createOrReadConcurrent(name));
        if (!user.isActive()) {
            return Optional.empty();
        }
        boolean changed = false;
        if (!roles.equals(user.getRoles())) {
            logger.info("Trusted-header user '{}': roles {} -> {}", name, user.getRoles(), roles);
            user.setRoles(new HashSet<>(roles));
            changed = true;
        }
        if (settings.groupSync()) {
            Set<Group> wanted = groupsFor(groups);
            Set<Long> wantedIds = wanted.stream().map(Group::getId).collect(Collectors.toSet());
            Set<Long> currentIds = user.getGroups() == null ? Set.of()
                    : user.getGroups().stream().map(Group::getId).collect(Collectors.toSet());
            if (!wantedIds.equals(currentIds)) {
                logger.info("Trusted-header user '{}': groups {} -> {}", name,
                        user.getGroups() == null ? "[]" : user.getGroups().stream().map(Group::getName).toList(),
                        wanted.stream().map(Group::getName).toList());
                user.setGroups(new HashSet<>(wanted));
                changed = true;
            }
        }
        if (changed) {
            user = userRepository.save(user);
        }
        return Optional.of(user);
    }

    /**
     * The application groups the sign-in proxy's values point at: a value equal to a
     * group's name or to its SSO role (maintainable in the admin UI, and it
     * travels with the staging export), plus renamings from GROUP_MAP. Values
     * that match nothing - "USER", "ADMIN" - simply contribute no group.
     */
    private Set<Group> groupsFor(String groupsHeader) {
        Set<String> keys = settings.groupKeysFor(groupsHeader);
        if (keys.isEmpty()) {
            return Set.of();
        }
        Map<Long, Group> found = new LinkedHashMap<>();
        groupRepository.findByNameInIgnoreCase(keys).forEach(g -> found.put(g.getId(), g));
        groupRepository.findBySsoRoleInIgnoreCase(keys).forEach(g -> found.put(g.getId(), g));
        return new HashSet<>(found.values());
    }

    private User createOrReadConcurrent(String name) {
        try {
            return create(name);
        } catch (DataIntegrityViolationException raced) {
            return userRepository.findByUsername(name).orElseThrow(() -> raced);
        }
    }

    private User create(String name) {
        User user = new User();
        user.setUsername(name);
        // The entity requires an address; the proxy sends only a name. A
        // reserved .invalid domain makes clear it is not a mailbox.
        user.setEmail(name.contains("@") ? name : name.replaceAll("[^A-Za-z0-9._-]", "_") + "@proxy.invalid");
        // Never usable for a password login: random and never told to anyone.
        user.setPassword(passwordEncoder.encode(UUID.randomUUID().toString()));
        user.setFirstName(name);
        user.setActive(true);
        user.setLoginProvider(LOGIN_PROVIDER);
        logger.info("Trusted-header user '{}' created on first access", name);
        return userRepository.save(user);
    }
}
