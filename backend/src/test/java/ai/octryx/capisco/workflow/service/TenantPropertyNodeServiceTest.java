package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.audit.model.AuditLogEntry;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.tenant.TenantService;
import ai.octryx.capisco.tenant.alias.TenantAlias;
import ai.octryx.capisco.tenant.alias.TenantAliasRepository;
import ai.octryx.capisco.tenant.alias.TenantAliasService;
import ai.octryx.capisco.tenant.property.Property;
import ai.octryx.capisco.tenant.property.PropertyRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Workflow node tenantPropertyNode: the same write as tenant management (alias or tenant), ADMIN only, fail closed,
 * audited with the executing user, and a dry run that writes nothing.
 */
class TenantPropertyNodeServiceTest {

    final Map<Long, Tenant> tenants = new HashMap<>();
    final Map<Long, TenantAlias> aliases = new HashMap<>();
    final Map<Long, Property> properties = new HashMap<>();
    final List<String[]> audits = new ArrayList<>();
    int saves;
    TenantPropertyNodeService node;

    @SuppressWarnings("unchecked")
    static <T> T proxy(Class<T> type, java.util.function.BiFunction<String, Object[], Object> call) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class[]{type}, (p, m, a) -> call.apply(m.getName(), a));
    }

    @BeforeEach
    void setUp() {
        property(1, "region", "string");
        property(2, "feature_flag", "boolean");
        property(3, "default_country", "string");
        Tenant demo = new Tenant("Demo Tenant", null);
        demo.setId(80L);
        demo.setExternalKey("7");
        demo.setPropertyValues(new HashMap<>(Map.of(3L, "FR")));
        tenants.put(80L, demo);
        TenantAlias ndb = new TenantAlias();
        ndb.setId(4L);
        ndb.setTenantId(80L);
        ndb.setAliasKey("ACME");
        aliases.put(4L, ndb);

        TenantRepository tenantRepo = proxy(TenantRepository.class, (m, a) -> switch (m) {
            case "findByExternalKey" -> tenants.values().stream().filter(t -> a[0].equals(t.getExternalKey())).toList();
            case "findById" -> Optional.ofNullable(copy(tenants.get((Long) a[0])));
            case "findByNameAndIdNot" -> tenants.values().stream().filter(t -> t.getName().equals(a[0]) && !t.getId().equals(a[1])).findFirst();
            case "findAll" -> List.copyOf(tenants.values());
            case "existsById" -> tenants.containsKey((Long) a[0]);
            case "save" -> { Tenant t = (Tenant) a[0]; tenants.put(t.getId(), copy(t)); saves++; yield t; }
            default -> throw new UnsupportedOperationException(m);
        });
        PropertyRepository propertyRepo = proxy(PropertyRepository.class, (m, a) -> switch (m) {
            case "findByKey" -> properties.values().stream().filter(p -> p.getKey().equals(a[0])).findFirst();
            case "findById" -> Optional.ofNullable(properties.get((Long) a[0]));
            case "findAll" -> List.copyOf(properties.values());
            default -> throw new UnsupportedOperationException(m);
        });
        TenantAliasRepository aliasRepo = proxy(TenantAliasRepository.class, (m, a) -> switch (m) {
            case "findByAliasKey" -> aliases.values().stream().filter(x -> x.getAliasKey().equals(a[0])).findFirst().map(this::copy);
            case "findById" -> Optional.ofNullable(copy(aliases.get((Long) a[0])));
            case "existsByAliasKey" -> aliases.values().stream().anyMatch(x -> x.getAliasKey().equals(a[0]));
            case "save" -> { TenantAlias x = (TenantAlias) a[0]; aliases.put(x.getId(), copy(x)); saves++; yield x; }
            default -> throw new UnsupportedOperationException(m);
        });
        AuditTrailService audit = new AuditTrailService(null, null) {
            @Override public AuditLogEntry writeAuditEntry(String action, String entityType, String entityId, String details, String outcome,
                                                           Long workflowId, String workflowName, Integer workflowVersion, String nodeId,
                                                           String username, String tenantId) {
                audits.add(new String[]{action, entityId, details, username, String.valueOf(workflowId), nodeId});
                return new AuditLogEntry();
            }
        };
        node = new TenantPropertyNodeService(tenantRepo, new TenantService(tenantRepo, propertyRepo, null, null), aliasRepo,
                new TenantAliasService(aliasRepo, tenantRepo, propertyRepo), propertyRepo, audit, null);
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void setAndClearOnAliasAndTenantLikeTenantManagementWithAudit() {
        as("alice", "ADMIN");
        var input = Map.<String, Object>of("input", Map.of("alias", "ACME", "region", " APAC "));
        var r = run(Map.of("targetType", "alias", "target", "${input.alias}", "property", "region", "operation", "set", "value", "${input.region}"),
                input, false);
        assertEquals(true, r.get("changed"));
        assertEquals("APAC", aliases.get(4L).getPropertyValues().get(1L), "normalised as on save");
        assertEquals("alice", r.get("changedBy"));
        assertArrayEquals(new String[]{"TENANT_PROPERTY_SET", "alias:ACME:region", "region: (inherited) -> 'APAC'", "alice", "130", "set-region"},
                audits.get(0));

        run(Map.of("targetType", "tenant", "target", "7", "property", "feature_flag", "operation", "set", "value", "true"), Map.of(), false);
        assertEquals("true", tenants.get(80L).getPropertyValues().get(2L));
        assertEquals("FR", tenants.get(80L).getPropertyValues().get(3L), "other values of the tenant stay");

        // Same value again: nothing written, no audit.
        int before = saves;
        var same = run(Map.of("targetType", "tenant", "target", "7", "property", "feature_flag", "value", "true"), Map.of(), false);
        assertEquals(false, same.get("changed"));
        assertEquals(before, saves);

        // empty = explicitly empty (stops inheritance), clear = no own value (inherits again).
        run(Map.of("targetType", "alias", "target", "ACME", "property", "region", "operation", "empty"), Map.of(), false);
        assertEquals("", aliases.get(4L).getPropertyValues().get(1L));
        run(Map.of("targetType", "alias", "target", "ACME", "property", "region", "operation", "clear"), Map.of(), false);
        assertFalse(aliases.get(4L).getPropertyValues().containsKey(1L));
        assertEquals(List.of("TENANT_PROPERTY_SET", "TENANT_PROPERTY_SET", "TENANT_PROPERTY_EMPTY", "TENANT_PROPERTY_CLEAR"),
                audits.stream().map(a -> a[0]).toList());
    }

    @Test
    void failsClosedOnInvalidValueUnknownPropertyOrTargetAndDisallowedKey() {
        as("alice", "ADMIN");
        assertThrows(IllegalArgumentException.class, () ->
                run(Map.of("targetType", "alias", "target", "ACME", "property", "unknown_property", "value", "x"), Map.of(), false));
        assertThrows(IllegalArgumentException.class, () ->
                run(Map.of("targetType", "alias", "target", "XYZ", "property", "region", "value", "APAC"), Map.of(), false));
        assertThrows(IllegalArgumentException.class, () ->
                run(Map.of("targetType", "tenant", "target", "999", "property", "region", "value", "APAC"), Map.of(), false));
        assertThrows(IllegalArgumentException.class, () ->
                run(Map.of("targetType", "alias", "target", "ACME", "property", "region", "operation", "set", "value", ""), Map.of(), false),
                "set without a value never writes the empty state");
        assertThrows(IllegalArgumentException.class, () ->
                run(Map.of("targetType", "alias", "target", "ACME", "property", "default_country", "value", "FR",
                        "allowedProperties", List.of("region", "feature_flag")), Map.of(), false));
        assertEquals(0, saves);
        assertEquals(List.of(), audits);
    }

    @Test
    void onlyAnAdminMayRunIt() {
        var config = Map.<String, Object>of("targetType", "alias", "target", "ACME", "property", "region", "value", "APAC");
        assertThrows(AccessDeniedException.class, () -> run(config, Map.of(), false), "no user (e.g. resumed by a timer)");
        as("bob", "USER");
        assertThrows(AccessDeniedException.class, () -> run(config, Map.of(), false));
        assertThrows(AccessDeniedException.class, () -> run(config, Map.of(), true), "not even a dry run");
        assertEquals(0, saves);
    }

    @Test
    void dryRunChecksEverythingAndWritesNothing() {
        as("alice", "ADMIN");
        var r = run(Map.of("targetType", "alias", "target", "ACME", "property", "region", "value", "EU"), Map.of(), true);
        assertEquals(true, r.get("dryRun"));
        assertEquals("EU", r.get("after"));
        assertEquals("Tenant property: set region=EU on alias ACME", r.get("wouldDo"));
        assertThrows(IllegalArgumentException.class, () ->
                run(Map.of("targetType", "alias", "target", "ACME", "property", "unknown_property", "value", "US"), Map.of(), true));
        assertEquals(0, saves);
        assertEquals(List.of(), audits);
        assertTrue(aliases.get(4L).getPropertyValues().isEmpty());
    }

    // ------------------------------------------------------------------ fixtures

    Map<String, Object> run(Map<String, Object> config, Map<String, Object> variables, boolean dryRun) {
        return node.execute(config, variables, "set-region", dryRun, Map.of("workflowId", 130L, "workflowName", "set region", "workflowVersion", 1));
    }

    void property(long id, String key, String type) {
        var p = new Property();
        p.setId(id);
        p.setKey(key);
        p.setName(key);
        p.setType(type);
        p.setCardinality("one");
        properties.put(id, p);
    }

    Tenant copy(Tenant t) {
        if (t == null) return null;
        var c = new Tenant(t.getName(), t.getParentId());
        c.setId(t.getId());
        c.setExternalKey(t.getExternalKey());
        c.setPropertyValues(new HashMap<>(t.getPropertyValues()));
        return c;
    }

    TenantAlias copy(TenantAlias a) {
        if (a == null) return null;
        var c = new TenantAlias();
        c.setId(a.getId());
        c.setTenantId(a.getTenantId());
        c.setAliasKey(a.getAliasKey());
        c.setPropertyValues(new HashMap<>(a.getPropertyValues()));
        return c;
    }

    static void as(String user, String... roles) {
        var auths = Arrays.stream(roles).map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user, "n/a", auths));
    }
}
