package ai.octryx.capisco.listmanager.service;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.listmanager.model.ListAvailability;
import ai.octryx.capisco.listmanager.model.ListDefinition;
import ai.octryx.capisco.listmanager.repository.ListAvailabilityRepository;
import ai.octryx.capisco.listmanager.repository.ListDefinitionRepository;
import ai.octryx.capisco.listmanager.repository.ListEntryRepository;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Who has which list. A shared list is often meant for some tenants and not for others. */
@Service
public class ListReleaseService {

    private static final Logger log = LoggerFactory.getLogger(ListReleaseService.class);

    private final ListDefinitionRepository definitions;
    private final ListAvailabilityRepository availability;
    private final ListEntryRepository entries;
    private final TenantRepository tenants;
    private final GroupRepository groups;

    public ListReleaseService(ListDefinitionRepository definitions,
                              ListAvailabilityRepository availability,
                              ListEntryRepository entries,
                              TenantRepository tenants,
                              GroupRepository groups) {
        this.definitions = definitions;
        this.availability = availability;
        this.entries = entries;
        this.tenants = tenants;
        this.groups = groups;
    }

    /**
     * Every tenant, and whether this list is released to them. All of them rather than only the released ones, because
     * the screen this feeds is where somebody decides - and deciding means seeing who does not have it as much as who
     * does.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> releasesOf(long listDefinitionId) {
        ListDefinition definition = definitions.findById(listDefinitionId)
                .orElseThrow(() -> new IllegalArgumentException("No list with id " + listDefinitionId));

        Map<Long, List<ListAvailability>> byTenant = new LinkedHashMap<>();
        for (ListAvailability row : availability.findByListDefinitionId(listDefinitionId)) {
            byTenant.computeIfAbsent(row.getTenant().getId(), id -> new ArrayList<>()).add(row);
        }

        // One statement for every tenant's count, not one per row of the screen.
        Map<Long, Long> entryCounts = new LinkedHashMap<>();
        for (Object[] row : entries.countByTenantFor(listDefinitionId)) {
            entryCounts.put((Long) row[0], ((Number) row[1]).longValue());
        }

        Long owner = definition.getTenant() == null ? null : definition.getTenant().getId();
        List<Tenant> everyTenant = TenantPlaces.distinct(tenants.findAll());
        Map<Long, List<Map<String, Object>>> ofTenant = groupsPerTenant();
        Map<Long, Object[]> depths = TenantPlaces.placesOf(everyTenant);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (Tenant tenant : TenantPlaces.inTreeOrder(everyTenant, depths)) {
            List<ListAvailability> held = byTenant.getOrDefault(tenant.getId(), List.of());
            boolean isOwner = tenant.getId().equals(owner);
            if (held.isEmpty() && !isOwner) {
                rows.add(notReleased(tenant, depths, ofTenant));
                continue;
            }

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("tenantId", tenant.getId());
            row.put("tenantName", tenant.getName());
            TenantPlaces.putPlace(row, tenant, depths);
            row.put("released", true);
            row.put("owner", isOwner);
            // The state as facts, not as a sentence. The screen says it in the reader's language; a sentence composed
            // here would arrive in English on a page in another language.
            row.put("tenantWide", isOwner || held.stream().anyMatch(a -> a.getGroup() == null));
            row.put("origin", held.stream().map(ListAvailability::getOrigin)
                    .filter(o -> o != null).findFirst().orElse(null));
            row.put("groups", held.stream()
                    .filter(a -> a.getGroup() != null)
                    .map(a -> Map.<String, Object>of("id", a.getGroup().getId(),
                            "name", a.getGroup().getName()))
                    .toList());
            /*
             * What could still be released inside this tenant. Offered even when
             * the whole tenant already has it, because narrowing a tenant-wide
             * release to particular groups is the normal way a tenant moves
             * from "everybody" to "the operations team".
             */
            row.put("availableGroups", ofTenant.getOrDefault(tenant.getId(), List.of()));
            row.put("entries", entryCounts.getOrDefault(tenant.getId(), 0L));
            rows.add(row);
        }

        /*
         * How many of a tenant's own sub-tenants hold the list. A release does not travel down the tree, so this
         * number shows what "the group has it" means for its members.
         */
        Map<Long, long[]> underneath = new LinkedHashMap<>();
        for (Map<String, Object> row : rows) {
            Long parent = (Long) row.get("parentTenantId");
            if (parent == null) {
                continue;
            }
            long[] tally = underneath.computeIfAbsent(parent, k -> new long[2]);
            tally[1]++;
            if (Boolean.TRUE.equals(row.get("released"))) {
                tally[0]++;
            }
        }
        for (Map<String, Object> row : rows) {
            long[] tally = underneath.get((Long) row.get("tenantId"));
            row.put("subTenants", tally == null ? 0L : tally[1]);
            row.put("subTenantsReleased", tally == null ? 0L : tally[0]);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("listDefinitionId", listDefinitionId);
        out.put("listName", definition.getName());
        out.put("ownerTenantId", owner);
        out.put("releasedTo", rows.stream().filter(r -> Boolean.TRUE.equals(r.get("released"))).count());
        out.put("tenants", rows);
        return out;
    }

    /** The groups of each tenant, so a release can be narrowed to one of them. Read once for the whole screen. */
    private Map<Long, List<Map<String, Object>>> groupsPerTenant() {
        Map<Long, List<Map<String, Object>>> out = new LinkedHashMap<>();
        for (Group group : groups.findAll()) {
            if (group.getTenant() == null) {
                continue;
            }
            out.computeIfAbsent(group.getTenant().getId(), k -> new ArrayList<>())
                    .add(Map.of("id", group.getId(), "name", group.getName()));
        }
        for (List<Map<String, Object>> perTenant : out.values()) {
            perTenant.sort((a, b) -> String.valueOf(a.get("name"))
                    .compareToIgnoreCase(String.valueOf(b.get("name"))));
        }
        return out;
    }

    private static Map<String, Object> notReleased(Tenant tenant, Map<Long, Object[]> depths,
                                                   Map<Long, List<Map<String, Object>>> ofTenant) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("tenantId", tenant.getId());
        row.put("tenantName", tenant.getName());
        TenantPlaces.putPlace(row, tenant, depths);
        row.put("released", false);
        row.put("owner", false);
        row.put("tenantWide", false);
        row.put("groups", List.of());
        row.put("availableGroups", ofTenant.getOrDefault(tenant.getId(), List.of()));
        row.put("entries", 0L);
        return row;
    }

    /** Gives the list to a tenant, or to one group inside it. Idempotent on purpose. */
    @Transactional
    public Map<String, Object> grant(long listDefinitionId, long tenantId, Long groupId) {
        ListDefinition definition = definitions.findById(listDefinitionId)
                .orElseThrow(() -> new IllegalArgumentException("No list with id " + listDefinitionId));
        Tenant tenant = tenants.findById(tenantId)
                .orElseThrow(() -> new IllegalArgumentException("No tenant with id " + tenantId));

        for (ListAvailability existing
                : availability.findByListDefinitionIdAndTenantId(listDefinitionId, tenantId)) {
            boolean sameScope = groupId == null
                    ? existing.getGroup() == null
                    : existing.getGroup() != null && groupId.equals(existing.getGroup().getId());
            if (sameScope) {
                return Map.of("granted", false, "alreadyHeld", true,
                        "listName", definition.getName(), "tenantName", tenant.getName());
            }
        }

        ListAvailability row = new ListAvailability();
        row.setListDefinition(definition);
        row.setTenant(tenant);
        if (groupId != null) {
            row.setGroup(groups.findById(groupId)
                    .orElseThrow(() -> new IllegalArgumentException("No group with id " + groupId)));
        }
        row.setOrigin("MANUAL");
        availability.save(row);
        log.info("Released list '{}' to tenant '{}'{}", definition.getName(), tenant.getName(),
                groupId == null ? "" : " (group " + groupId + ")");
        return Map.of("granted", true, "alreadyHeld", false,
                "listName", definition.getName(), "tenantName", tenant.getName());
    }

    /**
     * Takes back one group's release, leaving the tenant's others alone. Separate from revoking the whole tenant
     * because they are different decisions: "this team no longer maintains the list" is not "this tenant no longer has
     * it".
     */
    @Transactional
    public Map<String, Object> revokeGroup(long listDefinitionId, long tenantId, long groupId) {
        ListDefinition definition = definitions.findById(listDefinitionId)
                .orElseThrow(() -> new IllegalArgumentException("No list with id " + listDefinitionId));
        Tenant tenant = tenants.findById(tenantId)
                .orElseThrow(() -> new IllegalArgumentException("No tenant with id " + tenantId));

        List<ListAvailability> held =
                availability.findByListDefinitionIdAndTenantId(listDefinitionId, tenantId);
        ListAvailability match = held.stream()
                .filter(a -> a.getGroup() != null && a.getGroup().getId().equals(groupId))
                .findFirst().orElse(null);
        if (match == null) {
            return Map.of("revoked", false, "listName", definition.getName(),
                    "tenantName", tenant.getName());
        }
        if (held.size() == 1) {
            throw new IllegalArgumentException("This is the only release " + tenant.getName()
                    + " has for '" + definition.getName() + "'. Taking it back would take the"
                    + " list away from the tenant, which is a different decision - do that"
                    + " deliberately instead.");
        }
        String groupName = match.getGroup().getName();
        availability.delete(match);
        log.info("Revoked list '{}' from group '{}' of tenant '{}'",
                definition.getName(), groupName, tenant.getName());
        return Map.of("revoked", true, "listName", definition.getName(),
                "tenantName", tenant.getName(), "groupName", groupName);
    }

    /** Takes the list away from a tenant: every release of it, groups included. */
    @Transactional
    public Map<String, Object> revoke(long listDefinitionId, long tenantId) {
        ListDefinition definition = definitions.findById(listDefinitionId)
                .orElseThrow(() -> new IllegalArgumentException("No list with id " + listDefinitionId));
        Tenant tenant = tenants.findById(tenantId)
                .orElseThrow(() -> new IllegalArgumentException("No tenant with id " + tenantId));

        if (definition.getTenant() != null && definition.getTenant().getId().equals(tenantId)) {
            throw new IllegalArgumentException("'" + definition.getName() + "' belongs to "
                    + tenant.getName() + ". A tenant cannot be shut out of a list they own -"
                    + " hand the list to somebody else first, or archive it.");
        }

        List<ListAvailability> held =
                availability.findByListDefinitionIdAndTenantId(listDefinitionId, tenantId);
        if (held.isEmpty()) {
            return Map.of("revoked", false, "entriesKept", 0L,
                    "listName", definition.getName(), "tenantName", tenant.getName());
        }
        availability.deleteAll(held);

        long kept = entries.countByListDefinitionIdAndTenantId(listDefinitionId, tenantId);
        log.info("Revoked list '{}' from tenant '{}', {} of their entries kept",
                definition.getName(), tenant.getName(), kept);
        return Map.of("revoked", true, "entriesKept", kept,
                "listName", definition.getName(), "tenantName", tenant.getName());
    }
}
