package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.tenant.TenantService;
import ai.octryx.capisco.tenant.alias.TenantAlias;
import ai.octryx.capisco.tenant.alias.TenantAliasRepository;
import ai.octryx.capisco.tenant.alias.TenantAliasService;
import ai.octryx.capisco.tenant.property.Property;
import ai.octryx.capisco.tenant.property.PropertyRepository;
import ai.octryx.capisco.tenant.property.TenantPropertyValueCodec;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.*;

/**
 * Sets, clears or empties one tenant property of a tenant or alias, through the same services and checks as
 * tenant management. Fails closed: only a signed-in ADMIN, every change audited in the same transaction.
 */
@Service
public class TenantPropertyNodeService {

    static final Set<String> OPERATIONS = Set.of("set", "clear", "empty");

    private final TenantRepository tenants;
    private final TenantService tenantService;
    private final TenantAliasRepository aliases;
    private final TenantAliasService aliasService;
    private final PropertyRepository properties;
    private final AuditTrailService audit;
    private final TransactionTemplate tx;

    public TenantPropertyNodeService(TenantRepository tenants, TenantService tenantService, TenantAliasRepository aliases,
                                     TenantAliasService aliasService, PropertyRepository properties, AuditTrailService audit,
                                     @Nullable PlatformTransactionManager manager) {
        this.tenants = tenants;
        this.tenantService = tenantService;
        this.aliases = aliases;
        this.aliasService = aliasService;
        this.properties = properties;
        this.audit = audit;
        this.tx = manager == null ? null : new TransactionTemplate(manager);
    }

    /** {@code flow}: workflowId, workflowName, workflowVersion of the run (for the audit record). */
    public Map<String, Object> execute(Map<String, Object> config, Map<String, Object> context, String nodeId, boolean dryRun,
                                       Map<String, Object> flow) {
        String user = adminUser();
        String targetType = text(config.get("targetType"), context).toLowerCase(Locale.ROOT);
        String target = text(config.get("target"), context);
        String key = text(config.get("property"), context);
        String operation = text(config.getOrDefault("operation", "set"), context).toLowerCase(Locale.ROOT);
        if (!Set.of("tenant", "alias").contains(targetType)) throw new IllegalArgumentException("tenantProperty.invalidTargetType: " + targetType);
        if (target.isEmpty()) throw new IllegalArgumentException("tenantProperty.targetMissing");
        if (!OPERATIONS.contains(operation)) throw new IllegalArgumentException("tenantProperty.invalidOperation: " + operation);
        if (config.get("allowedProperties") instanceof Collection<?> allowed && !allowed.isEmpty()
                && allowed.stream().noneMatch(a -> key.equals(String.valueOf(a)))) {
            throw new IllegalArgumentException("tenantProperty.propertyNotAllowed: " + key);
        }
        Property property = properties.findByKey(key).orElseThrow(() -> new IllegalArgumentException("tenantProperty.unknownProperty: " + key));

        // The stored form of the new value (null = no own value), checked as on save.
        String raw = "set".equals(operation) ? text(config.get("value"), context) : "";
        if ("set".equals(operation) && raw.isEmpty()) throw new IllegalArgumentException("tenantProperty.valueMissing");
        String after;
        if ("clear".equals(operation)) after = null;
        else after = "tenant".equals(targetType) ? TenantService.checkedValue(property, raw) : TenantAliasService.checkedValue(property, raw);
        if ("set".equals(operation) && TenantPropertyValueCodec.read(after, property.getCardinality()).state() == TenantPropertyValueCodec.State.EMPTY) {
            throw new IllegalArgumentException("tenantProperty.valueMissing"); // "set" never writes the empty state by accident
        }

        Tenant tenant = null;
        TenantAlias alias = null;
        if ("tenant".equals(targetType)) {
            List<Tenant> found = tenants.findByExternalKey(target);
            if (found.size() != 1) throw new IllegalArgumentException("tenantProperty.unknownTarget: tenant " + target + " (" + found.size() + " found)");
            tenant = found.get(0);
        } else {
            alias = aliases.findByAliasKey(target).orElseThrow(() -> new IllegalArgumentException("tenantProperty.unknownTarget: alias " + target));
        }
        Map<Long, String> values = new HashMap<>(tenant != null ? tenant.getPropertyValues() : alias.getPropertyValues());
        String before = values.get(property.getId());
        boolean changed = !Objects.equals(before, after);

        var out = new LinkedHashMap<String, Object>();
        out.put("success", true);
        out.put("targetType", targetType);
        out.put("target", target);
        out.put("property", key);
        out.put("operation", operation);
        out.put("before", before);
        out.put("after", after);
        out.put("changed", changed);
        String what = operation + " " + key + (after == null ? "" : "=" + after) + " on " + targetType + " " + target;
        if (dryRun) {
            out.put("dryRun", true);
            out.put("wouldDo", changed ? "Tenant property: " + what : "Tenant property unchanged: " + what);
            return out;
        }
        if (!changed) return out;

        if (after == null) values.remove(property.getId());
        else values.put(property.getId(), after);
        final Tenant t = tenant;
        final TenantAlias a = alias;
        Runnable write = () -> {
            if (t != null) {
                var details = new Tenant(t.getName(), t.getParentId());
                details.setExternalKey(t.getExternalKey());
                details.setPropertyValues(values);
                tenantService.updateTenant(t.getId(), details);
            } else {
                var incoming = new TenantAlias();
                incoming.setAliasKey(a.getAliasKey());
                incoming.setTenantId(a.getTenantId());
                incoming.setPropertyValues(values);
                aliasService.update(a.getId(), incoming);
            }
            // Not fail-safe on purpose: without the record the change does not happen (rolled back with it).
            audit.writeAuditEntry("TENANT_PROPERTY_" + operation.toUpperCase(Locale.ROOT), "TENANT_PROPERTY",
                    targetType + ":" + target + ":" + key, key + ": " + (before == null ? "(inherited)" : "'" + before + "'") + " -> "
                            + (after == null ? "(inherited)" : "'" + after + "'"), "SUCCESS",
                    toLong(flow.get("workflowId")), flow.get("workflowName") == null ? null : String.valueOf(flow.get("workflowName")),
                    toInt(flow.get("workflowVersion")), nodeId, user, null);
        };
        if (tx == null) write.run();
        else tx.executeWithoutResult(s -> write.run());
        out.put("changedBy", user);
        return out;
    }

    /** The user the flow runs for; ADMIN required. */
    static String adminUser() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken
                || auth.getAuthorities().stream().noneMatch(g -> "ROLE_ADMIN".equals(g.getAuthority()))) {
            throw new AccessDeniedException("tenantProperty.adminRequired");
        }
        return auth.getName();
    }

    private static String text(Object raw, Map<String, Object> context) {
        Object v = WorkflowValueResolver.resolve(raw, context);
        return v == null || v instanceof Map || v instanceof Collection ? "" : String.valueOf(v).trim();
    }

    private static Long toLong(Object v) {
        try {
            return v == null ? null : Long.valueOf(String.valueOf(v));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Integer toInt(Object v) {
        try {
            return v == null ? null : Integer.valueOf(String.valueOf(v));
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
