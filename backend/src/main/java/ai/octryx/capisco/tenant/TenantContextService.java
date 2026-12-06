package ai.octryx.capisco.tenant;

import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashSet;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Supplies the tenant of the LOGGED-IN user and decides whether a tenantId parameter sent along by
 * the client may be used.
 */
@Service
public class TenantContextService implements ai.octryx.capisco.moduleapi.TenantContext {

    private static final Logger log = LoggerFactory.getLogger(TenantContextService.class);

    public static final String ALL_TENANTS_ROLE = "ALL_TENANTS";

    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final VisibleTenantKeyLookup keyValues;
    private final TenantRequestCheck requestCheck = new TenantRequestCheck(this);

    public TenantContextService(UserRepository userRepository, TenantRepository tenantRepository) {
        this(userRepository, tenantRepository, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public TenantContextService(UserRepository userRepository, TenantRepository tenantRepository,
                                ai.octryx.capisco.tenant.property.PropertyRepository propertyRepository) {
        this.userRepository = userRepository;
        this.tenantRepository = tenantRepository;
        this.keyValues = new VisibleTenantKeyLookup(tenantRepository, propertyRepository);
    }

    // ------------------------------------------------------------ Session

    /** User name from the SecurityContext, null when nobody is logged in. */
    public String getCurrentUsername() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        return auth.getName();
    }

    /** The logged-in user from the database. */
    @Transactional(readOnly = true)
    public Optional<User> getCurrentUser() {
        String username = getCurrentUsername();
        if (username == null) {
            return Optional.empty();
        }
        Optional<User> user = userRepository.findByUsername(username);
        if (user.isEmpty()) {
            log.warn("The signed-in user '{}' is no longer present in the database", username);
        }
        return user;
    }

    /** ADMIN detection: token authorities first, then the stored user. */
    public boolean isCurrentUserAdmin() {
        return TenantAssignments.carries(TenantAssignments.ADMIN_AUTHORITY, TenantAssignments.ADMIN_ROLE)
                || getCurrentUser().map(TenantAssignments::hasAdminRole).orElse(false);
    }

    public boolean reachesAllTenants() {
        return isCurrentUserAdmin()
                || TenantAssignments.carries(TenantAssignments.ALL_TENANTS_AUTHORITY, ALL_TENANTS_ROLE)
                || getCurrentUser().map(TenantAssignments::hasAllTenantsRole).orElse(false);
    }

    /** Same question for a user already loaded - saves a second lookup. */
    boolean reachesAllTenants(User user) {
        return reachesAllTenants() || TenantAssignments.hasAdminRole(user) || TenantAssignments.hasAllTenantsRole(user);
    }

    @Transactional(readOnly = true)
    public List<Long> currentGroupIds() {
        List<Long> ids = new ArrayList<>();
        getCurrentUser().ifPresent(user -> {
            if (user.getGroups() != null) {
                user.getGroups().forEach(group -> ids.add(group.getId()));
            }
        });
        if (ids.isEmpty()) {
            ids.add(-1L);
        }
        return ids;
    }

    /** Whether this user's own group memberships should narrow anything. */
    public boolean reachesEveryGroup() {
        return reachesAllTenants();
    }

    /** Tenant of the logged-in user, empty when none is assigned. */
    @Transactional(readOnly = true)
    public Optional<Tenant> getCurrentTenant() {
        return getCurrentUser().map(TenantAssignments::ownTenant);
    }

    /** Tenant id of the logged-in user, null when none is assigned. */
    @Transactional(readOnly = true)
    public Long getCurrentTenantId() {
        return getCurrentTenant().map(Tenant::getId).orElse(null);
    }

    @Transactional(readOnly = true)
    public Optional<Set<Tenant>> visibleTenants() {
        Optional<User> signedIn = getCurrentUser();
        if (signedIn.isEmpty()) {
            Optional<Set<Tenant>> ofTheRun = runScopeTenants();
            if (ofTheRun.isPresent()) {
                return ofTheRun;
            }
            throw new AccessDeniedException("No signed-in user - the tenant cannot be determined.");
        }
        User user = signedIn.get();

        if (reachesAllTenants(user)) {
            return Optional.empty();              // reaches every tenant: no restriction
        }

        List<Tenant> assigned = assignments(user);
        if (assigned.isEmpty()) {
            // DELIBERATELY an exception of its own, not the general one above: the tenant filter
            // catches "no logged-in user" and then lets the query run unfiltered (batch run).
            throw new NoTenantException("The user '" + user.getUsername()
                    + "' has no tenant assigned - tenant-scoped data is not accessible.",
                    KEY_NO_TENANT);
        }
        return Optional.of(subtree(assigned));
    }

    // ------------------------------------------------------ Scope of a run

    /**
     * Runs {@code body} with the tenant scope the run was STARTED with. A run that pauses
     * (approval, timer, waiting for an event) continues on a thread without a session.
     */
    public static <T> T withRunScope(TenantScopeSnapshot scope, java.util.function.Supplier<T> body) {
        return TenantRunScope.with(scope, body);
    }

    /**
     * Is the caller held to a subset of the tenants - a signed-in user who does not reach all of
     * them, or a run continuing in the scope of the user who started it?
     */
    @Transactional(readOnly = true)
    public boolean restrictedCaller() {
        if (getCurrentUsername() == null) {
            return TenantRunScope.current() != null;
        }
        return !reachesAllTenants();
    }

    private Optional<Set<Tenant>> runScopeTenants() {
        TenantScopeSnapshot scope = TenantRunScope.current();
        if (scope == null || getCurrentUsername() != null) {
            return Optional.empty();
        }
        Set<Tenant> found = new LinkedHashSet<>();
        for (Tenant t : tenantRepository.findAllById(scope.tenantIds())) {
            found.add(t);
        }
        return Optional.of(found);
    }

    /**
     * The visible tenants of a STORED user, not of the session - the same rule as {@link
     * #visibleTenants()}: every assignment with everything below it, an ADMIN or ALL_TENANTS holder
     * unrestricted, an inactive user or one without any assignment nobody.
     */
    @Transactional(readOnly = true)
    public TenantScopeSnapshot scopeOf(User user) {
        if (user == null || !user.isActive()) {
            return TenantScopeSnapshot.nobody();
        }
        if (TenantAssignments.storedRolesReachAll(user)) {
            return TenantScopeSnapshot.allTenants();
        }
        List<Tenant> assigned = assignments(user);
        if (assigned.isEmpty()) {
            return TenantScopeSnapshot.nobody();
        }
        return TenantScopeSnapshot.of(subtree(assigned).stream()
                .map(Tenant::getId).filter(java.util.Objects::nonNull).toList());
    }

    /** How many tenants the installation has; one or none means tenants separate nothing. */
    @Transactional(readOnly = true)
    public long tenantCount() {
        return tenantRepository.count();
    }

    /** Like {@link #visibleTenantIds()}, but null instead of a refusal for a caller without any tenant. */
    @Transactional(readOnly = true)
    public Optional<Set<Long>> visibleTenantIdsOrNone() {
        try {
            return visibleTenantIds();
        } catch (AccessDeniedException noScope) {
            return null;
        }
    }

    /** Ids of the visible tenants; empty Optional = unrestricted (see {@link #visibleTenants()}). */
    @Transactional(readOnly = true)
    public Optional<Set<Long>> visibleTenantIds() {
        return visibleTenants().map(tenants -> tenants.stream().map(Tenant::getId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new)));
    }

    /**
     * The visible tenants as a snapshot that survives a thread without a session - see {@link
     * TenantScopeSnapshot}.
     */
    @Transactional(readOnly = true)
    public TenantScopeSnapshot visibleTenantScope() {
        try {
            return visibleTenants()
                    .map(tenants -> TenantScopeSnapshot.of(
                            tenants.stream().map(Tenant::getId).toList()))
                    .orElseGet(TenantScopeSnapshot::allTenants);
        } catch (AccessDeniedException noScope) {
            return TenantScopeSnapshot.nobody();
        }
    }

    /** i18n key: no tenant is assigned to the user. */
    public static final String KEY_NO_TENANT = "tenantAccess.noneAssigned";
    /** i18n key: tenant present, but without a stored data id. */
    public static final String KEY_WITHOUT_DATA_ID = "tenantAccess.withoutDataId";

    /** How does the DataAccess of the logged-in user stand? */
    @Transactional(readOnly = true)
    public DataAccess dataAccess() {
        Optional<User> loggedIn = getCurrentUser();
        if (loggedIn.isEmpty()) {
            return DataAccess.NOT_SIGNED_IN;
        }
        User user = loggedIn.get();
        if (reachesAllTenants(user)) {
            return DataAccess.ALL;
        }
        List<Tenant> assigned = assignments(user);
        if (assigned.isEmpty()) {
            return DataAccess.NO_TENANT_ASSIGNED;
        }
        boolean anyDataId = subtree(assigned).stream()
                .map(Tenant::getExternalKey)
                .anyMatch(value -> value != null && !value.isBlank());
        return anyDataId ? DataAccess.SUBTREE : DataAccess.NO_DATA_ID;
    }

    /** The possible states of data access - see {@link #dataAccess()}. */
    public enum DataAccess {
        /** No logged-in user (schedule, queue, batch run). */
        NOT_SIGNED_IN,
        /** ADMIN - works across tenants, no restriction. */
        ALL,
        /** Own tenant including subtree - the normal case. */
        SUBTREE,
        /** Logged in, but without a tenant: sees NOTHING. */
        NO_TENANT_ASSIGNED,
        /** Tenant present, but nobody in the subtree has a data id: sees nothing. */
        NO_DATA_ID
    }

    /** The tenant including all descendants. Breadth-first search over {@code parent_id}. */
    @Transactional(readOnly = true)
    public Set<Tenant> subtree(Tenant root) {
        return TenantAssignments.subtree(tenantRepository.findAll(), root);
    }

    /** Several assignments: the union of their subtrees. */
    @Transactional(readOnly = true)
    public Set<Tenant> subtree(java.util.Collection<Tenant> roots) {
        Set<Tenant> union = new LinkedHashSet<>();
        for (Tenant root : roots) {
            if (root != null) union.addAll(subtree(root));
        }
        return union;
    }

    /** The values under which the visible tenants appear in the data. */
    @Transactional(readOnly = true)
    public Optional<Set<String>> visibleTenantKeys() {
        return visibleTenantKeys(TenantKeyKind.DATA_ID);
    }

    /** Like {@link #visibleTenantKeys()}, but in the key kind that the respective data source carries. */
    @Transactional(readOnly = true)
    public Optional<Set<String>> visibleTenantKeys(TenantKeyKind kind) {
        TenantKeyKind keyKind = kind != null ? kind : TenantKeyKind.DATA_ID;
        Optional<Set<Tenant>> visible = visibleTenants();
        if (visible.isEmpty()) {
            return Optional.empty();              // reaches every tenant: no restriction
        }
        return Optional.of(keyValues.keysOf(visible.get(), keyKind));
    }

    // ------------------------------------------------- Tenant of the session

    /** Reserved name of the session variables in a flow: {@code ${session.…}}. */
    public static final String VARIABLE_SESSION = "session";

    /** The session tenant and user as flow variables. */
    @Transactional(readOnly = true)
    public Map<String, Object> sessionVariables() {
        Map<String, Object> values = new HashMap<>();
        Tenant own = getCurrentTenant().orElse(null);
        values.put("tenant", own != null ? own.getExternalKey() : null);
        values.put("tenantName", own != null ? own.getName() : null);
        // These keys are referenced as ${session.*} in stored flow configurations; never rename them.
        values.put("user", getCurrentUsername());
        return values;
    }

    // ------------------------------------------------------------ Rules

    /**
     * Checks a tenant supplied by the client against the session and returns the tenant actually to
     * be used.
     */
    @Transactional(readOnly = true)
    public Long resolveTenantId(Long requestedTenantId) {
        return requestCheck.resolve(requestedTenantId);
    }

    /**
     * Text variant for endpoints whose tenantId comes in as a String. Numeric values run through
     * the same check as {@link #resolveTenantId(Long)}.
     */
    @Transactional(readOnly = true)
    public String resolveTenantIdText(String requestedTenantId) {
        return requestCheck.resolveText(requestedTenantId);
    }

    /** Every tenant the user is assigned to, direct assignment first. */
    static List<Tenant> assignments(User user) {
        return TenantAssignments.assignments(user);
    }
}
