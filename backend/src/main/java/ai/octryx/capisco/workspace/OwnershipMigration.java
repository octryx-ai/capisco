package ai.octryx.capisco.workspace;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import ai.octryx.capisco.workspace.ownership.WorkspaceUsages;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Gives every built object an owner, once: applications go to the workspace that lists them (see ApplicationHomeChooser),
 * objects used by exactly one workspace go to it, everything else becomes Global and is assigned where it is used.
 * Nothing is renamed; the report says what was decided.
 */
@Component
@Order(200)
public class OwnershipMigration implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(OwnershipMigration.class);
    private static final List<OwnedKind> OWNABLE = List.of(OwnedKind.WORKFLOW, OwnedKind.DATASET, OwnedKind.MAPPING_LIST);

    private final JdbcTemplate jdbc;
    private final WorkspaceOwnership ownership;
    private final WorkspaceUsages usages;
    private final OwnershipMigrationReport report;
    private final ApplicationHomeChooser homes;

    public OwnershipMigration(JdbcTemplate jdbc, WorkspaceOwnership ownership, WorkspaceUsages usages,
                              OwnershipMigrationReport report) {
        this.jdbc = jdbc;
        this.ownership = ownership;
        this.usages = usages;
        this.report = report;
        this.homes = new ApplicationHomeChooser(jdbc, usages);
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        dropInstallationWideDatasetNames();
        if (report.done()) return;
        Map<String, Object> result = migrate();
        report.save(result);
        log.info("Workspace ownership migration done: {} applications, {} objects",
                ((List<?>) result.get("applications")).size(), ((List<?>) result.get("objects")).size());
    }

    /** The decisions as a report; also written to the database by {@link #run}. */
    public Map<String, Object> migrate() {
        List<Map<String, Object>> applications = placeApplications();
        Map<Long, Map<OwnedKind, Set<String>>> usedBy = new LinkedHashMap<>();
        for (Long ws : jdbc.queryForList("SELECT id FROM workspaces ORDER BY id", Long.class)) {
            List<Long> apps = jdbc.queryForList("SELECT application_id FROM workspace_applications WHERE workspace_id = ?",
                    Long.class, ws);
            usedBy.put(ws, usages.ofApplicationsByAnyName(apps));
        }
        List<Map<String, Object>> objects = new ArrayList<>();
        for (OwnedKind kind : OwnedKind.values()) {
            if (!kind.placedByUsage() || !ownership.tableExists(kind.table())) continue;
            for (String ref : jdbc.queryForList("SELECT CAST(" + kind.keyColumn() + " AS VARCHAR(255)) FROM "
                    + kind.table() + " ORDER BY 1", String.class)) {
                List<Long> users = new ArrayList<>();
                usedBy.forEach((ws, used) -> { if (used.get(kind).contains(ref)) users.add(ws); });
                objects.add(decide(kind, ref, users));
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("applications", applications);
        out.put("objects", objects);
        return out;
    }

    private Map<String, Object> decide(OwnedKind kind, String ref, List<Long> users) {
        Map<String, Object> line = new LinkedHashMap<>();
        line.put("kind", kind.name());
        line.put("name", ownership.nameOf(kind, ref));
        if (kind.ownable() && users.size() == 1) {
            ownership.setOwner(kind, Long.parseLong(ref), users.get(0));
            line.put("owner", ownership.workspaceName(users.get(0)));
            line.put("assignedTo", List.of());
            return line;
        }
        List<String> assigned = new ArrayList<>();
        for (Long ws : users) {
            ownership.assign(kind, ref, ws, "migration");
            assigned.add(ownership.workspaceName(ws));
        }
        line.put("owner", "Global");
        line.put("assignedTo", assigned);
        if (kind.ownable() && users.isEmpty()) line.put("hint", "Used by no workspace; assign it or move it to one");
        return line;
    }

    /** An application listed by several workspaces keeps the one {@link ApplicationHomeChooser} picks. */
    private List<Map<String, Object>> placeApplications() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> app : jdbc.queryForList("SELECT id, name, type FROM applications ORDER BY id")) {
            long id = ((Number) app.get("id")).longValue();
            List<Map<String, Object>> listing = jdbc.queryForList("SELECT w.id, w.name FROM workspace_applications wa "
                    + "JOIN workspaces w ON w.id = wa.workspace_id WHERE wa.application_id = ? "
                    + "ORDER BY w.sort_order, w.name, w.id", id);
            Map<String, Object> line = new LinkedHashMap<>();
            line.put("application", app.get("name"));
            if (listing.isEmpty()) {
                line.put("workspace", null);
                if (!"MODULE".equals(app.get("type")))
                    line.put("hint", "Belongs to no workspace; add it to one so builders can work on it");
            } else if (listing.size() == 1) {
                line.put("workspace", listing.get(0).get("name"));
            } else {
                List<Long> candidates = listing.stream().map(w -> ((Number) w.get("id")).longValue()).toList();
                ApplicationHomeChooser.Choice home = homes.choose(id, candidates);
                jdbc.update("DELETE FROM workspace_applications WHERE application_id = ? AND workspace_id <> ?", id,
                        home.workspaceId());
                line.put("workspace", ownership.workspaceName(home.workspaceId()));
                List<String> others = listing.stream().filter(w -> ((Number) w.get("id")).longValue() != home.workspaceId())
                        .map(w -> String.valueOf(w.get("name"))).toList();
                line.put("hint", "Kept here because " + home.reason() + "; was also listed in " + String.join(", ", others)
                        + "; use \"Copy application to workspace\" if it is needed there");
            }
            out.add(line);
        }
        return out;
    }

    /** Dataset names are unique per owner now; the old installation-wide constraint would refuse a second one. */
    private void dropInstallationWideDatasetNames() {
        try {
            for (String constraint : jdbc.queryForList("SELECT tc.constraint_name FROM information_schema.table_constraints tc "
                    + "JOIN information_schema.constraint_column_usage cu ON cu.constraint_name = tc.constraint_name "
                    + "AND cu.table_name = tc.table_name WHERE lower(tc.table_name) = 'datasets' "
                    + "AND tc.constraint_type = 'UNIQUE' AND lower(cu.column_name) = 'name'", String.class)) {
                jdbc.execute("ALTER TABLE datasets DROP CONSTRAINT " + constraint);
                log.info("Dropped the installation-wide unique dataset name ({})", constraint);
            }
        } catch (RuntimeException e) {
            log.warn("Unique dataset names not checked: {}", e.getMessage());
        }
    }
}
