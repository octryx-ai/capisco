package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.listmanager.dto.ListEntryDTO;
import ai.octryx.capisco.listmanager.model.ListDefinition;
import ai.octryx.capisco.listmanager.model.ListEntry;
import ai.octryx.capisco.listmanager.repository.ListDefinitionRepository;
import ai.octryx.capisco.listmanager.service.ListManagementService;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.user.User;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.*;

/**
 * Workflow node "List entry": adds, changes or ends one entry of a list for a tenant, as the person the run acts for and
 * through the List Manager's own rules (the list must be released to them, only their tenants). A dry run writes nothing.
 */
@Service
public class ListEntryNodeService {

    static final Set<String> OPERATIONS = Set.of("create", "update", "end");

    private final ListManagementService lists;
    private final ListDefinitionRepository definitions;
    private final TenantContextService tenants;
    private final AuditTrailService audit;

    public ListEntryNodeService(ListManagementService lists, ListDefinitionRepository definitions,
                                TenantContextService tenants, AuditTrailService audit) {
        this.lists = lists;
        this.definitions = definitions;
        this.tenants = tenants;
        this.audit = audit;
    }

    /** {@code flow}: workflowName and workflowVersion of the run, for the audit record. */
    public Map<String, Object> execute(Map<String, Object> config, Map<String, Object> vars, boolean dryRun,
                                       Map<String, Object> flow) {
        User user = tenants.getCurrentUser().orElseThrow(() -> new AccessDeniedException(
                "A list entry is written as a person: start this workflow from a page or as a signed-in user"));
        String operation = text(config.getOrDefault("operation", "create"), vars).toLowerCase(Locale.ROOT);
        if (!OPERATIONS.contains(operation)) throw new IllegalArgumentException("Unknown operation '" + operation + "'");
        ListDefinition list = list(text(config.get("list"), vars));
        String tenantText = text(config.get("tenant"), vars);
        Long tenantId = tenants.resolveTenantId(tenantText.isEmpty() ? null : Long.valueOf(tenantText));
        if (tenantId == null) throw new IllegalArgumentException("Name the tenant the entry belongs to");
        if (!definitions.isUsableBy(list.getId(), tenantId, tenants.currentGroupIds(), tenants.reachesEveryGroup())) {
            throw new AccessDeniedException("The list '" + list.getName() + "' is not released to you");
        }
        Map<String, String> values = values(config.get("values"), vars);
        ListEntryDTO existing = existing(config, vars, list.getId(), tenantId, !"create".equals(operation));

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("operation", operation);
        result.put("list", list.getName());
        result.put("tenantId", tenantId);
        if (dryRun) {
            result.put("wouldDo", (existing == null ? "add to " : operation + " entry " + existing.getId() + " of ")
                    + list.getName());
            return result;
        }
        ListEntryDTO saved;
        if (existing == null) {
            ListEntryDTO dto = new ListEntryDTO();
            dto.setListDefinitionId(list.getId());
            dto.setTenantId(tenantId);
            dto.setFromDate(date(config.get("fromDate"), vars, null));
            dto.setToDate(date(config.get("toDate"), vars, null));
            dto.setStatus(ListEntry.EntryStatus.ACTIVE);
            dto.setValues(values);
            saved = lists.createListEntry(dto, user.getId());
        } else {
            Map<String, String> merged = new LinkedHashMap<>(existing.getValues() == null ? Map.of() : existing.getValues());
            merged.putAll(values);
            existing.setValues(merged);
            existing.setTenantId(tenantId);
            existing.setFromDate(date(config.get("fromDate"), vars, existing.getFromDate()));
            if ("end".equals(operation)) {
                existing.setStatus(ListEntry.EntryStatus.EXPIRED);
                existing.setToDate(LocalDate.now());
            } else {
                existing.setToDate(date(config.get("toDate"), vars, existing.getToDate()));
                if (existing.getStatus() == null) existing.setStatus(ListEntry.EntryStatus.ACTIVE);
            }
            saved = lists.updateListEntry(existing.getId(), existing, user.getId());
        }
        audit.record("LIST_ENTRY_" + (existing == null ? "CREATE" : operation.toUpperCase(Locale.ROOT)), "LIST_ENTRY",
                String.valueOf(saved.getId()), "List " + list.getName() + ", tenant " + tenantId + ", workflow "
                        + flow.getOrDefault("workflowName", "?") + " v" + flow.getOrDefault("workflowVersion", "?"));
        result.put("entryId", saved.getId());
        result.put("status", String.valueOf(saved.getStatus()));
        result.put("created", existing == null);
        return result;
    }

    /** By id, unique identifier or exact name; the identifier wins over a name. */
    private ListDefinition list(String ref) {
        if (ref.isEmpty()) throw new IllegalArgumentException("Name the list");
        if (ref.matches("\\d+")) {
            Optional<ListDefinition> byId = definitions.findById(Long.valueOf(ref));
            if (byId.isPresent()) return byId.get();
        }
        return definitions.findByUniqueIdentifier(ref)
                .or(() -> definitions.findAll().stream().filter(d -> ref.equalsIgnoreCase(d.getName())).findFirst())
                .orElseThrow(() -> new IllegalArgumentException("No list '" + ref + "'"));
    }

    /**
     * The entry to change: by its id, or the active entry whose column holds a value. Create with a match column
     * changes such an entry instead of adding a second one; update and end need one.
     */
    private ListEntryDTO existing(Map<String, Object> config, Map<String, Object> vars, Long listId, Long tenantId,
                                  boolean required) {
        String entryId = text(config.get("entryId"), vars);
        if (!entryId.isEmpty()) return lists.getListEntry(Long.valueOf(entryId), tenantId);
        String column = text(config.get("matchColumn"), vars);
        String value = text(config.get("matchValue"), vars);
        if (column.isEmpty() || value.isEmpty()) {
            if (required) throw new IllegalArgumentException("Name the entry: its id, or a column and the value it holds");
            return null;
        }
        Optional<ListEntryDTO> found = lists.getListEntries(listId, tenantId, value, PageRequest.of(0, 200)).stream()
                .filter(e -> e.getStatus() == ListEntry.EntryStatus.ACTIVE && e.getValues() != null
                        && value.equals(e.getValues().get(column)))
                .findFirst();
        if (found.isEmpty() && required) {
            throw new IllegalArgumentException("No active entry with " + column + " = " + value);
        }
        return found.orElse(null);
    }

    /** Column values as a map ({column: value}) or lines "column = value"; ${...} placeholders filled. */
    private static Map<String, String> values(Object raw, Map<String, Object> vars) {
        Map<String, String> out = new LinkedHashMap<>();
        if (raw instanceof Map<?, ?> map) {
            map.forEach((k, v) -> {
                if (k != null && !String.valueOf(k).isBlank()) out.put(String.valueOf(k).strip(), text(v, vars));
            });
        } else if (raw instanceof String lines) {
            for (String line : lines.split("\\R")) {
                int eq = line.indexOf('=');
                if (eq > 0) out.put(line.substring(0, eq).strip(), text(line.substring(eq + 1).strip(), vars));
            }
        }
        return out;
    }

    private static LocalDate date(Object raw, Map<String, Object> vars, LocalDate fallback) {
        String text = text(raw, vars);
        if (text.isEmpty()) return fallback;
        try {
            return LocalDate.parse(text.length() > 10 ? text.substring(0, 10) : text);
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("Not a date (yyyy-MM-dd): " + text);
        }
    }

    private static String text(Object raw, Map<String, Object> vars) {
        Object v = WorkflowValueResolver.resolve(raw, vars);
        return v == null || v instanceof Map || v instanceof Collection ? "" : String.valueOf(v).trim();
    }
}
