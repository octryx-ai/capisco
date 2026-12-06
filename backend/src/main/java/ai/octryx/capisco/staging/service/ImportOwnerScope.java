package ai.octryx.capisco.staging.service;

import java.util.Map;
import java.util.Set;

/**
 * The workspace an import changes and the owner each owned file gets (a workspace id, or null for Global). Lookups
 * by name or uuid add these clauses, so an import never matches another workspace's object.
 */
record ImportOwnerScope(Long workspaceId, Map<String, Long> ownerByPath, Set<String> globalPaths) {

    /** Tables whose rows have an owner column. */
    static final Set<String> OWNED_TABLES = Set.of("workflows", "datasets", "mapping_lists");

    /** The owner of a file: Global when the plan says so, else the target workspace. */
    Long ownerOf(String path) {
        if (path != null && globalPaths.contains(path)) return null;
        return path != null && ownerByPath.containsKey(path) ? ownerByPath.get(path) : workspaceId;
    }

    /** SQL condition selecting rows of the file's owner. */
    String ownerClause(String path) {
        Long owner = ownerOf(path);
        return owner == null ? "workspace_id IS NULL" : "workspace_id = " + owner;
    }

    /** Datasets a layout or query of the target may name: its own and Global ones, own first. */
    String datasetScope() {
        return workspaceId == null ? "workspace_id IS NULL" : "(workspace_id = " + workspaceId + " OR workspace_id IS NULL)";
    }

    String datasetOrder() {
        return workspaceId == null ? "id" : "CASE WHEN workspace_id = " + workspaceId + " THEN 0 ELSE 1 END, id";
    }

    /** Applications of the target workspace or of none: another workspace's application of the same name stays apart. */
    String applicationScope() {
        String unplaced = "id NOT IN (SELECT application_id FROM workspace_applications)";
        return workspaceId == null ? unplaced : "(id IN (SELECT application_id FROM workspace_applications "
                + "WHERE workspace_id = " + workspaceId + ") OR " + unplaced + ")";
    }

    /** A by-name lookup narrowed to what the target may see; other statements are returned unchanged. */
    String narrow(String sql) {
        String trimmed = sql.trim();
        if (trimmed.equals("SELECT id FROM datasets WHERE name = :w"))
            return trimmed + " AND " + datasetScope() + " ORDER BY " + datasetOrder();
        if (trimmed.equals("SELECT id FROM applications WHERE name = :w"))
            return trimmed + " AND " + applicationScope() + " ORDER BY id";
        return sql;
    }
}
