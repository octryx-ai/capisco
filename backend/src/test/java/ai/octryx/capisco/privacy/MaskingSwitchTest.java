package ai.octryx.capisco.privacy;

import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** The switch: optional and off by default, mandatory cannot be switched off, switching off is audited. */
class MaskingSwitchTest {

    final List<PiiMaskingPolicy> policies = new ArrayList<>();
    final Map<String, PiiUserPreference> prefs = new HashMap<>();
    final List<String> audited = new ArrayList<>();
    Set<String> roles = Set.of("USER");
    Long tenant = 12L;

    final AppBuilderPageAccessService access = new AppBuilderPageAccessService(null, null, null, null) {
        @Override public String currentUsername() { return "analyst"; }
        @Override public Set<String> currentRoles() { return roles; }
        @Override public Set<Long> currentGroupIds() { return Set.of(3L); }
    };

    final TenantContextService tenants = new TenantContextService(null, null) {
        @Override public Long getCurrentTenantId() { return tenant; }
    };

    final TenantRepository tenantRepo = MaskingFixture.proxy(TenantRepository.class, (m, a) -> {
        if (!m.equals("findById")) return null;
        Tenant t = new Tenant();
        t.setId((Long) a[0]);
        t.setParentId(((Long) a[0]) == 12L ? 1L : null); // 12 sits below 1
        return Optional.of(t);
    });

    final AuditTrailService audit = new AuditTrailService(null, null) {
        @Override public void record(String action, String entityType, String entityId, String details) {
            audited.add(action + " " + entityId);
        }
    };

    final MaskingSwitch sw = new MaskingSwitch(
            MaskingFixture.proxy(PiiMaskingPolicyRepository.class, (m, a) -> m.equals("findAll") ? List.copyOf(policies) : null),
            MaskingFixture.proxy(PiiUserPreferenceRepository.class, (m, a) -> switch (m) {
                case "findById" -> Optional.ofNullable(prefs.get((String) a[0]));
                case "save" -> { var p = (PiiUserPreference) a[0]; prefs.put(p.getUsername(), p); yield p; }
                default -> null;
            }),
            access, tenants, tenantRepo, audit);

    private void policy(PiiMaskingPolicy.Scope scope, String value, PiiMaskingPolicy.Mode mode) {
        PiiMaskingPolicy p = new PiiMaskingPolicy();
        p.setScope(scope);
        p.setScopeValue(value);
        p.setMode(mode);
        policies.add(p);
    }

    @Test
    @DisplayName("Default: optional and off; the user's choice is kept on the server")
    void defaultOptionalOff() {
        assertFalse(sw.active());
        assertTrue(sw.set(true).active());
        assertTrue(prefs.get("analyst").isMasked());
        assertFalse(sw.set(false).active());
        assertEquals(List.of("PII_MASKING_ON analyst", "PII_MASKING_OFF analyst"), audited);
    }

    @Test
    @DisplayName("Mandatory: on, and switching it off is refused (and the attempt audited)")
    void mandatoryCannotBeDisabled() {
        policy(PiiMaskingPolicy.Scope.ROLE, "USER", PiiMaskingPolicy.Mode.MANDATORY);
        prefs.put("analyst", new PiiUserPreference("analyst", false));
        var state = sw.state();
        assertTrue(state.active());
        assertTrue(state.mandatory());
        assertThrows(AccessDeniedException.class, () -> sw.set(false));
        assertTrue(sw.active());
        assertEquals(List.of("PII_MASKING_OFF_REFUSED analyst"), audited);
    }

    @Test
    @DisplayName("Scopes: a policy on a parent tenant covers the child; another role's policy does not apply")
    void scopes() {
        policy(PiiMaskingPolicy.Scope.ROLE, "AUDITOR", PiiMaskingPolicy.Mode.MANDATORY);
        assertFalse(sw.state().mandatory());
        policy(PiiMaskingPolicy.Scope.TENANT, "1", PiiMaskingPolicy.Mode.MANDATORY);
        sw.forgetPolicies();
        assertTrue(sw.state().mandatory());
    }

    @Test
    @DisplayName("DEFAULT_ON: on until the user switches it off - which is allowed and audited")
    void defaultOn() {
        policy(PiiMaskingPolicy.Scope.GROUP, "3", PiiMaskingPolicy.Mode.DEFAULT_ON);
        assertTrue(sw.active());
        assertFalse(sw.set(false).active());
        assertEquals(List.of("PII_MASKING_OFF analyst"), audited);
    }
}
