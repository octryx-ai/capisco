package ai.octryx.capisco.workspace;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceUsages;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.*;

/**
 * Picks the one workspace of an application that several workspaces list: the one whose datasets its pages use most,
 * then the one that opens on one of its pages, then the first listing.
 */
final class ApplicationHomeChooser {

    /** The chosen workspace and why, for the migration report. */
    record Choice(long workspaceId, String reason) {}

    private final JdbcTemplate jdbc;
    private final WorkspaceUsages usages;

    ApplicationHomeChooser(JdbcTemplate jdbc, WorkspaceUsages usages) {
        this.jdbc = jdbc;
        this.usages = usages;
    }

    /** {@code candidates} are the listing workspaces in listing order; the first one is the last fallback. */
    Choice choose(long applicationId, List<Long> candidates) {
        Set<String> used = usages.ofApplicationsByAnyName(List.of(applicationId)).get(OwnedKind.DATASET);
        Map<Long, Integer> overlap = new LinkedHashMap<>();
        for (Long ws : candidates) {
            Set<String> own = datasetsOf(ws, applicationId);
            own.retainAll(used);
            overlap.put(ws, own.size());
        }
        int best = Collections.max(overlap.values());
        List<Long> leaders = candidates.stream().filter(ws -> overlap.get(ws) == best).toList();
        if (best > 0 && leaders.size() == 1)
            return new Choice(leaders.get(0), "its pages use most of this workspace's datasets");
        for (Long ws : leaders)
            if (startsOnApplication(ws, applicationId))
                return new Choice(ws, "this workspace opens on one of its pages");
        return new Choice(leaders.get(0), "listed here first");
    }

    /** Datasets the workspace owns or that its other, singly listed applications use. */
    private Set<String> datasetsOf(long workspaceId, long applicationId) {
        Set<String> out = new HashSet<>(jdbc.queryForList(
                "SELECT CAST(id AS VARCHAR(20)) FROM datasets WHERE workspace_id = ?", String.class, workspaceId));
        List<Long> own = jdbc.queryForList("SELECT application_id FROM workspace_applications wa WHERE workspace_id = ? "
                + "AND application_id <> ? AND (SELECT count(*) FROM workspace_applications o "
                + "WHERE o.application_id = wa.application_id) = 1", Long.class, workspaceId, applicationId);
        if (!own.isEmpty()) out.addAll(usages.ofApplicationsByAnyName(own).get(OwnedKind.DATASET));
        return out;
    }

    private boolean startsOnApplication(long workspaceId, long applicationId) {
        String start = jdbc.queryForObject("SELECT start_path FROM workspaces WHERE id = ?", String.class, workspaceId);
        if (start == null || start.isBlank()) return false;
        String appStart = jdbc.queryForObject("SELECT start_path FROM applications WHERE id = ?", String.class,
                applicationId);
        if (start.equals(appStart)) return true;
        return jdbc.queryForList("SELECT id FROM appbuilder_page WHERE application_id = ?", Long.class, applicationId)
                .stream().anyMatch(page -> start.equals("/appbuilder/" + page + "/view"));
    }
}
