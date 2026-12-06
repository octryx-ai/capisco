package ai.octryx.capisco.workspace;

import ai.octryx.capisco.application.service.AddressSlug;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.workspace.ownership.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Copies an application into another workspace: its pages, menu entries and the workspace-owned workflows, datasets
 * and mapping lists it uses. Global references stay references and are assigned to the target; the copy is
 * independent of the original.
 */
@Service
public class ApplicationCopier {

    private static final List<String> PAGE_KEYS = List.of("pageId", "detailPageId", "modelsPageId", "overviewPageId",
            "publishPageId", "navigateTo");
    private static final Pattern PAGE_PATH = Pattern.compile("(/appbuilder/)(\\d{1,18})(?=[/?#\"\\\\]|$)");
    private static final List<OwnedKind> COPIED = List.of(OwnedKind.DATASET, OwnedKind.MAPPING_LIST, OwnedKind.WORKFLOW);

    private final JdbcTemplate jdbc;
    private final RowCopier rows;
    private final WorkspaceOwnership ownership;
    private final WorkspaceAccess access;
    private final WorkspaceUsages usages;
    private final ApplicationPlacement placement;
    private final AuditTrailService audit;

    public ApplicationCopier(JdbcTemplate jdbc, RowCopier rows, WorkspaceOwnership ownership, WorkspaceAccess access,
                             WorkspaceUsages usages, ApplicationPlacement placement, AuditTrailService audit) {
        this.jdbc = jdbc;
        this.rows = rows;
        this.ownership = ownership;
        this.access = access;
        this.usages = usages;
        this.placement = placement;
        this.audit = audit;
    }

    /** Copies the application and returns the new application's id with what was copied and assigned. */
    @Transactional
    public Map<String, Object> copy(long applicationId, long target, String wishedName) {
        Long source = ownership.workspaceOfApplication(applicationId);
        if (Objects.equals(source, target))
            throw new WorkspaceRuleViolation("sameWorkspace", "The application already belongs to this workspace");
        access.requireBuild(target, "a copy of the application");
        if (!access.isAdmin()) access.requireBuild(source, "the application to copy");
        Map<String, Object> app = jdbc.queryForMap("SELECT name, slug FROM applications WHERE id = ?", applicationId);
        String name = wishedName == null || wishedName.isBlank() ? String.valueOf(app.get("name")) : wishedName.trim();

        Map<OwnedKind, Set<String>> used = usages.ofApplications(List.of(applicationId), source);
        Map<OwnedKind, List<Long>> owned = ownedBySource(used, source);
        refuseNameClashes(owned, target);

        Map<OwnedKind, Map<String, String>> ids = new EnumMap<>(OwnedKind.class);
        owned.forEach((kind, list) -> ids.put(kind, copyObjects(kind, list, target)));
        rewriteWorkflowGraphs(ids);
        int assigned = assignGlobals(used, target);

        long copy = rows.copy("applications", applicationId, Map.of("name", name, "slug", freeAddress(name, target)));
        rows.copyLinks("application_roles", "application_id", applicationId, copy);
        placement.place(copy, target);
        Map<Long, Long> pages = rows.copyChildren("appbuilder_page", "application_id", applicationId, copy,
                Map.of("owner", access.username()));
        Map<String, String> pageIds = asText(pages);
        pages.forEach((oldPage, newPage) -> copyPageVersions(oldPage, newPage, ids, pageIds));
        int menus = copyMenus(applicationId, copy, pageIds);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("applicationId", copy);
        out.put("pages", pages.size());
        out.put("menuEntries", menus);
        owned.forEach((kind, list) -> out.put(kind.name(), list.size()));
        out.put("assignedGlobals", assigned);
        audit.record("COPY_APPLICATION", "APPLICATION", String.valueOf(copy), "Application \"" + app.get("name")
                + "\": before in workspace \"" + ownership.workspaceName(source) + "\" only; after also copied as \""
                + name + "\" into workspace \"" + ownership.workspaceName(target) + "\"");
        return out;
    }

    private Map<OwnedKind, List<Long>> ownedBySource(Map<OwnedKind, Set<String>> used, Long source) {
        Map<OwnedKind, List<Long>> out = new EnumMap<>(OwnedKind.class);
        for (OwnedKind kind : COPIED) {
            List<Long> list = new ArrayList<>();
            for (String ref : used.getOrDefault(kind, Set.of())) {
                Optional<WorkspaceOwnership.Owner> owner = ownership.ownerOf(kind, ref);
                if (owner.isPresent() && !owner.get().global() && Objects.equals(owner.get().workspaceId(), source))
                    list.add(Long.parseLong(ref));
            }
            out.put(kind, list);
        }
        return out;
    }

    private void refuseNameClashes(Map<OwnedKind, List<Long>> owned, long target) {
        List<String> clashes = new ArrayList<>();
        owned.forEach((kind, list) -> list.forEach(id -> {
            String name = ownership.nameOf(kind, String.valueOf(id));
            if (ownership.nameTaken(kind, name, target, null)) clashes.add(kind.label() + " \"" + name + "\"");
        }));
        if (!clashes.isEmpty())
            throw new WorkspaceRuleViolation("nameTaken", "The target workspace already has " + String.join(", ", clashes)
                    + "; rename them there or copy into another workspace");
    }

    private Map<String, String> copyObjects(OwnedKind kind, List<Long> ids, long target) {
        Map<String, String> out = new LinkedHashMap<>();
        for (Long id : ids) {
            long copy = rows.copy(kind.table(), id, Map.of("workspace_id", target));
            out.put(String.valueOf(id), String.valueOf(copy));
            switch (kind) {
                case DATASET -> {
                    rows.copyChildren("dataset_columns", "dataset_id", id, copy, Map.of());
                    rows.copyChildren("dataset_metrics", "dataset_id", id, copy, Map.of());
                    rows.copyChildren("dataset_acl", "dataset_id", id, copy, Map.of());
                    rows.copyLinks("dataset_datasources", "dataset_id", id, copy);
                }
                case MAPPING_LIST -> rows.copyChildren("mapping_items", "mapping_list_id", id, copy, Map.of())
                        .forEach((oldItem, newItem) ->
                                rows.copyLinks("mapping_item_source_values", "mapping_item_id", oldItem, newItem));
                case WORKFLOW -> rows.copyChildren("workflow_versions", "workflow_id", id, copy, Map.of());
                default -> { }
            }
        }
        return out;
    }

    /** Copied workflows name copied sub-workflows and datasets by their new ids. */
    private void rewriteWorkflowGraphs(Map<OwnedKind, Map<String, String>> ids) {
        for (String workflow : ids.getOrDefault(OwnedKind.WORKFLOW, Map.of()).values()) {
            for (Map<String, Object> v : jdbc.queryForList("SELECT id, CAST(nodes_data AS VARCHAR) AS nodes "
                    + "FROM workflow_versions WHERE workflow_id = ?", Long.parseLong(workflow))) {
                String nodes = remapAll((String) v.get("nodes"), ids);
                jdbc.update("UPDATE workflow_versions SET nodes_data = CAST(? AS " + jsonType() + ") WHERE id = ?",
                        nodes, v.get("id"));
            }
        }
    }

    private void copyPageVersions(long oldPage, long newPage, Map<OwnedKind, Map<String, String>> ids,
                                  Map<String, String> pageIds) {
        Map<Long, Long> versions = rows.copyChildren("appbuilder_page_version", "page_id", oldPage, newPage, Map.of());
        for (Long version : versions.values()) {
            String layout = jdbc.queryForObject("SELECT layout_json FROM appbuilder_page_version WHERE id = ?",
                    String.class, version);
            String fresh = remapPagePaths(ReferenceScanner.remap(remapAll(layout, ids), PAGE_KEYS, pageIds), pageIds);
            jdbc.update("UPDATE appbuilder_page_version SET layout_json = ? WHERE id = ?", fresh, version);
        }
    }

    private int copyMenus(long applicationId, long copy, Map<String, String> pageIds) {
        Map<Long, Long> menus = rows.copyChildren("menu_items", "application_id", applicationId, copy, Map.of());
        for (Map.Entry<Long, Long> menu : menus.entrySet()) {
            Map<String, Object> row = jdbc.queryForMap("SELECT parent_id, path FROM menu_items WHERE id = ?",
                    menu.getValue());
            Long parent = row.get("parent_id") == null ? null : ((Number) row.get("parent_id")).longValue();
            jdbc.update("UPDATE menu_items SET parent_id = ?, path = ? WHERE id = ?",
                    parent != null && menus.containsKey(parent) ? menus.get(parent) : parent,
                    remapPagePaths((String) row.get("path"), pageIds), menu.getValue());
            rows.copyLinks("menu_item_roles", "menu_item_id", menu.getKey(), menu.getValue());
        }
        return menus.size();
    }

    private int assignGlobals(Map<OwnedKind, Set<String>> used, long target) {
        int count = 0;
        for (Map.Entry<OwnedKind, Set<String>> entry : used.entrySet()) {
            for (String ref : entry.getValue()) {
                Optional<WorkspaceOwnership.Owner> owner = ownership.ownerOf(entry.getKey(), ref);
                if (owner.isPresent() && owner.get().global()
                        && ownership.assign(entry.getKey(), ref, target, access.username())) count++;
            }
        }
        return count;
    }

    private String freeAddress(String name, long target) {
        String key = jdbc.queryForObject("SELECT workspace_key FROM workspaces WHERE id = ?", String.class, target);
        String base = AddressSlug.clean(name + "-" + key);
        Set<String> taken = new HashSet<>();
        for (Map<String, Object> row : jdbc.queryForList("SELECT name, slug FROM applications")) {
            String own = AddressSlug.clean((String) row.get("slug"));
            taken.add(own != null ? own : AddressSlug.clean((String) row.get("name")));
        }
        String address = base;
        for (int n = 2; taken.contains(address); n++) address = base + "-" + n;
        return address;
    }

    private static String remapAll(String json, Map<OwnedKind, Map<String, String>> ids) {
        String out = json;
        for (Map.Entry<OwnedKind, Map<String, String>> entry : ids.entrySet())
            out = ReferenceScanner.remap(out, ReferenceScanner.idKeys(entry.getKey()), entry.getValue());
        return out;
    }

    private static String remapPagePaths(String text, Map<String, String> pageIds) {
        if (text == null) return null;
        Matcher m = PAGE_PATH.matcher(text);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            String fresh = pageIds.get(m.group(2));
            m.appendReplacement(sb, Matcher.quoteReplacement(m.group(1) + (fresh == null ? m.group(2) : fresh)));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    private static Map<String, String> asText(Map<Long, Long> ids) {
        Map<String, String> out = new HashMap<>();
        ids.forEach((k, v) -> out.put(String.valueOf(k), String.valueOf(v)));
        return out;
    }

    private String jsonType() {
        try {
            String product = jdbc.execute((java.sql.Connection c) -> c.getMetaData().getDatabaseProductName());
            return product != null && product.toLowerCase(Locale.ROOT).contains("postgres") ? "jsonb" : "VARCHAR";
        } catch (RuntimeException unknown) {
            return "jsonb";
        }
    }
}
