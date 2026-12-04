package ai.octryx.capisco.listmanager.service;

import ai.octryx.capisco.tenant.Tenant;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Where each tenant sits in the tenant tree, for the release screen. */
final class TenantPlaces {

    private TenantPlaces() {
    }

    /** Each tenant once. {@code findAll} does not promise that. */
    static List<Tenant> distinct(List<Tenant> all) {
        Map<Long, Tenant> byId = new LinkedHashMap<>();
        for (Tenant tenant : all) {
            byId.putIfAbsent(tenant.getId(), tenant);
        }
        return new ArrayList<>(byId.values());
    }

    /**
     * Where a tenant sits, so a release can be read rather than guessed. Many tenants are somebody's sub-tenant - a
     * regional company sits under its group - and a flat list of a hundred names makes a release impossible to judge:
     * granting to the group and granting to one of its members look identical.
     */
    static void putPlace(Map<String, Object> row, Tenant tenant,
                                 Map<Long, Object[]> depths) {
        Object[] place = depths.get(tenant.getId());
        row.put("depth", place == null ? 0 : (Integer) place[0]);
        row.put("parentTenantId", tenant.getParentId());
        row.put("parentTenantName", place == null ? null : place[1]);
    }

    /**
     * Depth and parent name for every tenant. Walked from the roots rather than by following each tenant's parents
     * upwards: the second is a loop per row, and a cycle in the data would make it run forever instead of simply
     * leaving somebody out.
     */
    static Map<Long, Object[]> placesOf(List<Tenant> all) {
        Map<Long, Tenant> byId = new LinkedHashMap<>();
        Map<Long, List<Tenant>> children = new LinkedHashMap<>();
        for (Tenant tenant : all) {
            byId.put(tenant.getId(), tenant);
        }
        for (Tenant tenant : all) {
            Long parent = tenant.getParentId() != null && byId.containsKey(tenant.getParentId())
                    ? tenant.getParentId() : null;
            children.computeIfAbsent(parent, k -> new ArrayList<>()).add(tenant);
        }
        Map<Long, Object[]> out = new LinkedHashMap<>();
        walk(children, null, 0, null, out);
        return out;
    }

    private static void walk(Map<Long, List<Tenant>> children, Long parentId, int depth,
                             String parentName, Map<Long, Object[]> out) {
        List<Tenant> here = children.getOrDefault(parentId, List.of());
        List<Tenant> sorted = new ArrayList<>(here);
        sorted.sort((a, b) -> a.getName().compareToIgnoreCase(b.getName()));
        for (Tenant tenant : sorted) {
            if (out.containsKey(tenant.getId())) {
                continue; // a cycle in the data; recorded once and not followed twice
            }
            out.put(tenant.getId(), new Object[] {depth, parentName});
            walk(children, tenant.getId(), depth + 1, tenant.getName(), out);
        }
    }

    /** The tenants in the order the tree reads: a parent, then what hangs under it. */
    static List<Tenant> inTreeOrder(List<Tenant> all, Map<Long, Object[]> places) {
        Map<Long, Tenant> byId = new LinkedHashMap<>();
        for (Tenant tenant : all) {
            byId.putIfAbsent(tenant.getId(), tenant);
        }
        // Kept apart by id, never by comparing two Tenant objects. Some of these arrive as Hibernate proxies - the ones
        // already touched through an availability row - and Tenant.equals compares getClass() first, so a proxy and a
        // loaded instance of the same tenant are not equal to each other.
        List<Tenant> out = new ArrayList<>();
        Set<Long> seen = new java.util.LinkedHashSet<>();
        for (Long id : places.keySet()) {
            Tenant tenant = byId.get(id);
            if (tenant != null && seen.add(id)) {
                out.add(tenant);
            }
        }
        /*
         * Anything the walk did not reach - a tenant whose parent is missing -
         * still belongs on the screen. Left out it would silently be unreleasable.
         */
        for (Tenant tenant : all) {
            if (seen.add(tenant.getId())) {
                out.add(tenant);
            }
        }
        return out;
    }
}
