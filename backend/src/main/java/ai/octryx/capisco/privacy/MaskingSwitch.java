package ai.octryx.capisco.privacy;

import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Whether masking is on for the caller: a mandatory policy, their own choice, or a DEFAULT_ON policy they did not switch off.
 * Switching is audited; policies are cached for {@link #POLICY_TTL_MS}, the user's choice is read fresh.
 */
@Service
public class MaskingSwitch {

    static final long POLICY_TTL_MS = 30_000;

    /** What the header shows. preference null = the user never touched the switch. */
    public record State(boolean active, boolean mandatory, boolean defaultOn, Boolean preference) {
        public static State off() {
            return new State(false, false, false, null);
        }
    }

    private final PiiMaskingPolicyRepository policies;
    private final PiiUserPreferenceRepository preferences;
    private final AppBuilderPageAccessService access;
    private final TenantContextService tenants;
    private final TenantRepository tenantRepository;
    private final AuditTrailService audit;

    private volatile List<PiiMaskingPolicy> cached;
    private volatile long cachedAt;

    public MaskingSwitch(PiiMaskingPolicyRepository policies, PiiUserPreferenceRepository preferences,
                         AppBuilderPageAccessService access, TenantContextService tenants,
                         TenantRepository tenantRepository, AuditTrailService audit) {
        this.policies = policies;
        this.preferences = preferences;
        this.access = access;
        this.tenants = tenants;
        this.tenantRepository = tenantRepository;
        this.audit = audit;
    }

    /** True when the current request must be answered masked. Nobody signed in: off (there is no data either). */
    @Transactional(readOnly = true)
    public boolean active() {
        return state().active();
    }

    @Transactional(readOnly = true)
    public State state() {
        String user = access.currentUsername();
        if (user == null) {
            return State.off();
        }
        PiiMaskingPolicy.Mode mode = applicableMode();
        boolean mandatory = mode == PiiMaskingPolicy.Mode.MANDATORY;
        boolean defaultOn = mode == PiiMaskingPolicy.Mode.DEFAULT_ON;
        Boolean preference = preferences.findById(user).map(PiiUserPreference::isMasked).orElse(null);
        boolean active = mandatory || (preference != null ? preference : defaultOn);
        return new State(active, mandatory, defaultOn, preference);
    }

    /** The user's switch. Refused (403) when a policy makes masking mandatory and the user wants it off. */
    @Transactional
    public State set(boolean masked) {
        String user = access.currentUsername();
        if (user == null) {
            throw new AccessDeniedException("Not signed in");
        }
        State before = state();
        if (!masked && before.mandatory()) {
            audit.record("PII_MASKING_OFF_REFUSED", "PII_MASKING", user, "Masking is mandatory for " + user);
            throw new AccessDeniedException("privacy.masking.mandatory");
        }
        PiiUserPreference pref = preferences.findById(user).orElseGet(() -> new PiiUserPreference(user, masked));
        pref.setMasked(masked);
        preferences.save(pref);
        if (before.active() != masked) {
            audit.record(masked ? "PII_MASKING_ON" : "PII_MASKING_OFF", "PII_MASKING", user,
                    (masked ? "Personal data masked by " : "Personal data shown unmasked to ") + user);
        }
        return state();
    }

    /** MANDATORY if any applicable policy says so, else DEFAULT_ON if one says that, else null. */
    PiiMaskingPolicy.Mode applicableMode() {
        List<PiiMaskingPolicy> all = policies();
        if (all.isEmpty()) {
            return null;
        }
        Set<String> roles = null;
        Set<String> groups = null;
        Set<String> tenantChain = null;
        PiiMaskingPolicy.Mode found = null;
        for (PiiMaskingPolicy p : all) {
            if (p.getMode() == null || p.getScope() == null) {
                continue;
            }
            String value = p.getScopeValue() == null ? "" : p.getScopeValue().trim();
            boolean applies = switch (p.getScope()) {
                case ALL -> true;
                case ROLE -> {
                    if (roles == null) {
                        roles = access.currentRoles();
                    }
                    yield roles.contains(value.toUpperCase(Locale.ROOT).replaceFirst("^ROLE_", ""));
                }
                case GROUP -> {
                    if (groups == null) {
                        groups = new HashSet<>();
                        for (Long id : access.currentGroupIds()) {
                            groups.add(String.valueOf(id));
                        }
                    }
                    yield groups.contains(value);
                }
                case TENANT -> {
                    if (tenantChain == null) {
                        tenantChain = tenantChain();
                    }
                    yield tenantChain.contains(value);
                }
            };
            if (applies) {
                if (p.getMode() == PiiMaskingPolicy.Mode.MANDATORY) {
                    return PiiMaskingPolicy.Mode.MANDATORY;
                }
                found = p.getMode();
            }
        }
        return found;
    }

    /** The user's assigned tenant and every tenant above it: a policy on a parent covers its children. */
    private Set<String> tenantChain() {
        Set<String> chain = new HashSet<>();
        Long id = tenants.getCurrentTenantId();
        for (int i = 0; id != null && i < 32 && chain.add(String.valueOf(id)); i++) {
            id = tenantRepository.findById(id).map(Tenant::getParentId).orElse(null);
        }
        return chain;
    }

    /** Policies are read again on the next request (this pod; the others follow within the TTL). */
    void forgetPolicies() {
        cached = null;
    }

    List<PiiMaskingPolicy> policies() {
        List<PiiMaskingPolicy> c = cached;
        if (c == null || System.currentTimeMillis() - cachedAt > POLICY_TTL_MS) {
            c = List.copyOf(policies.findAll());
            cached = c;
            cachedAt = System.currentTimeMillis();
        }
        return c;
    }

    // ------------------------------------------------------------------ administration

    @Transactional(readOnly = true)
    public List<PiiMaskingPolicy> listPolicies() {
        return policies.findAll();
    }

    @Transactional
    public PiiMaskingPolicy savePolicy(PiiMaskingPolicy in) {
        if (in.getScope() == null || in.getMode() == null) {
            throw new IllegalArgumentException("Scope and mode are required");
        }
        String value = in.getScope() == PiiMaskingPolicy.Scope.ALL ? "*"
                : in.getScopeValue() == null ? "" : in.getScopeValue().trim();
        if (value.isEmpty()) {
            throw new IllegalArgumentException("Name the role, group or tenant");
        }
        if (in.getScope() == PiiMaskingPolicy.Scope.ROLE) {
            value = value.toUpperCase(Locale.ROOT).replaceFirst("^ROLE_", "");
        }
        if ((in.getScope() == PiiMaskingPolicy.Scope.GROUP || in.getScope() == PiiMaskingPolicy.Scope.TENANT)
                && !value.matches("\\d{1,18}")) {
            throw new IllegalArgumentException("A group or tenant is named by its id");
        }
        final String scopeValue = value;
        PiiMaskingPolicy target = policies.findAll().stream()
                .filter(p -> p.getScope() == in.getScope() && scopeValue.equals(p.getScopeValue()))
                .findFirst().orElseGet(PiiMaskingPolicy::new);
        target.setScope(in.getScope());
        target.setScopeValue(scopeValue);
        target.setMode(in.getMode());
        target.setNote(in.getNote());
        target.setChangedBy(access.currentUsername());
        target.setChangedAt(LocalDateTime.now());
        PiiMaskingPolicy saved = policies.save(target);
        cached = null;
        audit.record("PII_POLICY_SAVE", "PII_MASKING_POLICY", String.valueOf(saved.getId()),
                saved.getScope() + " " + scopeValue + " -> " + saved.getMode());
        return saved;
    }

    @Transactional
    public void deletePolicy(Long id) {
        policies.findById(id).ifPresent(p -> {
            policies.delete(p);
            audit.record("PII_POLICY_DELETE", "PII_MASKING_POLICY", String.valueOf(id),
                    p.getScope() + " " + p.getScopeValue() + " (" + p.getMode() + ") removed");
        });
        cached = null;
    }
}
