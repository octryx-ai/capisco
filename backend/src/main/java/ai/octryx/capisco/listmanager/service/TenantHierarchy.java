package ai.octryx.capisco.listmanager.service;

import ai.octryx.capisco.tenant.Tenant;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** The tenant pickers of the list administration: as a tree with readable parent chains. */
final class TenantHierarchy {

    private TenantHierarchy() {
    }

    /** Depth-first, siblings by name; a tenant below level 1 shows its parent chain without the root. */
    static List<Map<String, Object>> tree(List<Tenant> allTenants) {
        List<Map<String, Object>> result = new ArrayList<>();
        allTenants.stream()
            .filter(tenant -> tenant.getParentId() == null)
            .sorted((a, b) -> a.getName().compareToIgnoreCase(b.getName()))
            .forEach(root -> add(root, allTenants, result, 0));
        return result;
    }

    private static void add(Tenant tenant, List<Tenant> allTenants, List<Map<String, Object>> result, int level) {
        Map<String, Object> tenantMap = new HashMap<>();
        tenantMap.put("id", tenant.getId());
        tenantMap.put("name", tenant.getName());
        tenantMap.put("level", level);
        tenantMap.put("parentId", tenant.getParentId());
        String displayName = tenant.getName();
        if (level > 1) {
            String parentChain = chainBelowRoot(tenant, allTenants);
            if (!parentChain.isEmpty()) {
                displayName = parentChain + " -> " + tenant.getName();
            }
        }
        tenantMap.put("displayName", displayName);
        result.add(tenantMap);

        allTenants.stream()
            .filter(t -> t.getParentId() != null && t.getParentId().equals(tenant.getId()))
            .sorted((a, b) -> a.getName().compareToIgnoreCase(b.getName()))
            .forEach(child -> add(child, allTenants, result, level + 1));
    }

    /** The names of the tenant's ancestors from level 1 down, joined by arrows; empty for a child of the root. */
    private static String chainBelowRoot(Tenant tenant, List<Tenant> allTenants) {
        if (tenant.getParentId() == null) {
            return tenant.getName();
        }
        Tenant parent = allTenants.stream()
            .filter(t -> t.getId().equals(tenant.getParentId()))
            .findFirst()
            .orElse(null);
        if (parent == null) {
            return "Unknown Parent";
        }
        if (parent.getParentId() == null) {
            return "";
        }
        String parentChain = chainBelowRoot(parent, allTenants);
        return parentChain.isEmpty() ? parent.getName() : parentChain + " -> " + parent.getName();
    }
}
