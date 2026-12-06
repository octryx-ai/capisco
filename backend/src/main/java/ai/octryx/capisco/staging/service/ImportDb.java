package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import java.util.*;
import java.util.function.Supplier;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Lookups of the import in this environment's tables, by uuid, name or id. */
final class ImportDb {

    private final Supplier<EntityManager> entityManager;
    
    EntityManager em() {
        return entityManager.get();
    }
    
    private final ImportRun run;

    ImportDb(ImportRun run, Supplier<EntityManager> entityManager) {
        this.run = run;
        this.entityManager = entityManager;
    }

    @SuppressWarnings("unchecked")
    List<Object[]> localRows(Stored b) {
        try {
            return em().createNativeQuery("SELECT " + b.idField() + ", "
                    + b.nameField() + ", id FROM " + b.table()).getResultList();
        } catch (Exception e) {
            return List.of();
        }
    }

    @SuppressWarnings("unchecked")
    List<Object[]> entriesHere(Long listId) {
        try {
            return em().createNativeQuery(
                    "SELECT source_value, display_value, text_value FROM mapping_items "
                            + "WHERE mapping_list_id = :id").setParameter("id", listId).getResultList();
        } catch (Exception e) {
            return List.of();
        }
    }

    @SuppressWarnings("unchecked")
    List<String> rolesOf(String table, String column, Long id) {
        try {
            List<?> hits = em().createNativeQuery(
                    "SELECT role FROM " + table + " WHERE " + column + " = :id")
                    .setParameter("id", id).getResultList();
            List<String> roles = new ArrayList<>();
            hits.forEach(r -> roles.add(String.valueOf(r)));
            return roles;
        } catch (Exception e) {
            return List.of();
        }
    }

    @SuppressWarnings("unchecked")
    List<String> rolesToMenu(Long id) {
        try {
            List<?> hits = em().createNativeQuery(
                    "SELECT role FROM menu_item_roles WHERE menu_item_id = :id")
                    .setParameter("id", id).getResultList();
            List<String> roles = new ArrayList<>();
            hits.forEach(r -> roles.add(String.valueOf(r)));
            return roles;
        } catch (Exception e) {
            return List.of();
        }
    }

    long countWhere(String table, String column, Long id) {
        try {
            Number n = (Number) em().createNativeQuery(
                    "SELECT count(*) FROM " + table + " WHERE " + column + " = :id")
                    .setParameter("id", id).getSingleResult();
            return n.longValue();
        } catch (Exception e) {
            return 0;
        }
    }

    String scriptContent(Long id) {
        try {
            List<?> hits = em().createNativeQuery(
                    "SELECT v.content FROM scripts s JOIN script_versions v ON v.script_id = s.id "
                            // The same coalesce as in the export: otherwise the comparison reports a change where
                            // there is none - a script without a released version always counted as changed.
                            + "AND v.version_number = coalesce(s.active_version, s.current_version) "
                            + "WHERE s.id = :id")
                    .setParameter("id", id).getResultList();
            return hits.isEmpty() ? null : String.valueOf(hits.get(0));
        } catch (Exception e) {
            return null;
        }
    }

    Object firstValue(String sql, String value) {
        if (value == null) return null;
        List<?> hits = em().createNativeQuery(narrow(sql)).setParameter("w", value).getResultList();
        return hits.isEmpty() ? null : hits.get(0);
    }

    Long number(String sql, Long id) {
        try {
            Object value = em().createNativeQuery(sql).setParameter("w", id).getSingleResult();
            return value == null ? null : ((Number) value).longValue();
        } catch (Exception e) {
            return null;
        }
    }

    boolean assignedVariable(String name) {
        try {
            List<?> hits = em().createNativeQuery(
                    "SELECT value FROM environment_variable WHERE name = :w")
                    .setParameter("w", name).getResultList();
            return !hits.isEmpty() && hits.get(0) != null
                    && !String.valueOf(hits.get(0)).isBlank();
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * A field's value as this environment stores it: a theme's tokens with reference lists by id, a page route with
     * the page's id here instead of the uuid the repository carries. Anything else as it stands in the file.
     */
    Object localValue(ImportKind importKind, JsonNode content, String field) {
        String raw = text(content, field);
        if ("appbuilder_themes".equals(importKind.table()) && "tokens".equals(field)) {
            return LayoutReferences.mappingToIds(raw, mappingListIds());
        }
        if (raw != null && raw.contains("/appbuilder/") && field.equals(PAGE_ROUTE_COLUMNS.get(importKind.table()))) {
            return LayoutReferences.appbuilderPathsToIds(raw, pageIds());
        }
        return value(content, field);
    }

    Map<String, Long> pageIds() {
        return stableIds("SELECT uuid, id FROM appbuilder_page WHERE uuid IS NOT NULL");
    }

    /** One id looked up by name, or null when this installation has no such thing. */
    Long idOf(String statement, String name) {
        if (name == null || name.isBlank()) {
            return null;
        }
        List<?> found = em().createNativeQuery(narrow(statement))
                .setParameter("w", name).setMaxResults(1).getResultList();
        return found.isEmpty() ? null : ((Number) found.get(0)).longValue();
    }

    /** A by-name lookup narrowed to the running workspace import; unchanged without one. */
    String narrow(String sql) {
        ImportOwnerScope scope = run.scope.get();
        return scope == null ? sql : scope.narrow(sql);
    }

    /** The owner column value for a new row of an owned table, or absent when nothing is scoped. */
    Optional<Long> newOwner(String table) {
        ImportOwnerScope scope = run.scope.get();
        if (scope == null || !ImportOwnerScope.OWNED_TABLES.contains(table)) return Optional.empty();
        return Optional.ofNullable(scope.ownerOf(run.path.get()));
    }

    boolean ownerScoped(String table) {
        return run.scope.get() != null && ImportOwnerScope.OWNED_TABLES.contains(table);
    }

    /** What still uses a data source here, or null when nothing does. */
    String dataSourceInUse(Long id) {
        List<String> users = new ArrayList<>();
        for (String[] u : DATA_SOURCE_USERS) {
            try {
                Number n = (Number) em().createNativeQuery(
                                "SELECT count(*) FROM " + u[0] + " WHERE " + u[1] + " = :id")
                        .setParameter("id", id).getSingleResult();
                if (n != null && n.longValue() > 0) users.add(n + " " + u[2] + (n.longValue() == 1 ? "" : "s"));
            } catch (Exception tableNotHere) {
                // A table this installation does not have holds no reference.
            }
        }
        return users.isEmpty() ? null : String.join(", ", users);
    }

    /** Workflows by uuid - what a layout or a graph from the repository names them by. */
    Map<String, Long> workflowIds() {
        return stableIds("SELECT uuid, id FROM workflows WHERE uuid IS NOT NULL");
    }

    @SuppressWarnings("unchecked")
    Map<String, Long> stableIds(String sql) {
        Map<String, Long> out = new HashMap<>();
        for (Object[] r : (List<Object[]>) em().createNativeQuery(sql).getResultList()) {
            out.put(String.valueOf(r[0]), ((Number) r[1]).longValue());
        }
        return out;
    }

    /** Reference lists by uuid - what a layout from the repository names them by. */
    @SuppressWarnings("unchecked")
    Map<String, Long> mappingListIds() {
        Map<String, Long> out = new java.util.HashMap<>();
        for (Object[] l : (List<Object[]>) em().createNativeQuery(
                "SELECT id, uuid FROM mapping_lists WHERE uuid IS NOT NULL").getResultList()) {
            out.put(String.valueOf(l[1]), ((Number) l[0]).longValue());
        }
        return out;
    }

    /** Names instead of identifiers in the preview - a UUID says nothing to anybody. */
    String pageName(Long id) {
        return firstText("SELECT name FROM appbuilder_page WHERE id = :w", id);
    }

    String flowName(Long id) {
        return firstText("SELECT name FROM workflows WHERE id = :w", id);
    }

    String firstText(String sql, Long id) {
        try {
            List<?> hits = em().createNativeQuery(sql).setParameter("w", id).getResultList();
            return hits.isEmpty() || hits.get(0) == null ? "?" : String.valueOf(hits.get(0));
        } catch (Exception e) {
            return "?";
        }
    }

    long count(String table, String column, String value) {
        try {
            Number n = (Number) em()
                    .createNativeQuery("SELECT count(*) FROM " + table + " WHERE " + column + " = :w")
                    .setParameter("w", value).getSingleResult();
            return n.longValue();
        } catch (Exception e) {
            return 0;
        }
    }

    /**
     * The local row a file means. Datasets by their uuid first, so a dataset renamed at the origin is found and
     * renamed here; by name for files and installations from before the uuid.
     */
    Long kindId(ImportKind importKind, JsonNode content, String identifier) {
        if ("datasets".equals(importKind.table())) {
            ImportOwnerScope scope = run.scope.get();
            Long byUuid = scope == null ? idToIdentifier("datasets", text(content, "uuid"))
                    : firstId("SELECT id FROM datasets WHERE uuid = :w AND " + scope.ownerClause(run.path.get()),
                            text(content, "uuid"));
            if (byUuid != null) return byUuid;
        }
        Long id = idOfKind(importKind, identifier);
        if (id == null && identifier != null && "menu_items".equals(importKind.table())) id = run.adoptedMenus.get().get(identifier);
        return id;
    }

    /** The row a file means; in a workspace import only a row of the file's owner. */
    Long idOfKind(ImportKind importKind, String identifier) {
        String sql = "SELECT id FROM " + importKind.table() + " WHERE " + importKind.idField() + " = :w";
        ImportOwnerScope scope = run.scope.get();
        if (scope != null && ImportOwnerScope.OWNED_TABLES.contains(importKind.table()))
            sql += " AND " + scope.ownerClause(run.path.get());
        return firstId(sql, identifier);
    }

    /**
     * A data source by its stable id first - so a source renamed at the origin is still recognised - and by name for
     * files and installations from before the id (it is then adopted from the file).
     */
    Long connectionId(String table, JsonNode content) {
        String uuid = text(content, "uuid");
        if ("datasources".equals(table) && uuid != null && !uuid.isBlank()) {
            Long byId = idToIdentifier(table, uuid);
            if (byId != null) return byId;
        }
        return idToName(table, text(content, "name"));
    }

    String nameOf(String table, Long id) {
        Object n = em().createNativeQuery("SELECT name FROM " + table + " WHERE id = :id")
                .setParameter("id", id).getSingleResult();
        return n == null ? null : String.valueOf(n);
    }

    Long idToIdentifier(String table, String uuid) {
        return firstId("SELECT id FROM " + table + " WHERE uuid = :w", uuid);
    }

    Long idToName(String table, String name) {
        return firstId("SELECT id FROM " + table + " WHERE name = :w", name);
    }

    Long firstId(String sql, String value) {
        if (value == null) return null;
        try {
            List<?> hits = em().createNativeQuery(narrow(sql)).setParameter("w", value).getResultList();
            return hits.isEmpty() ? null : ((Number) hits.get(0)).longValue();
        } catch (Exception e) {
            return null;
        }
    }
}
