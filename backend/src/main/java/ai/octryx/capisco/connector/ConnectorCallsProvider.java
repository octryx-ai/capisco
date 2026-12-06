package ai.octryx.capisco.connector;

import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Column;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.ColumnType;
import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.privacy.MaskType;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Connector calls from the audit trail as a page data provider: reads, writes and tests with user, outcome and the
 * approver of an approved run. Administrators see every connector, workspace owners those assigned to their
 * workspaces, everybody else nothing.
 */
@Component
public class ConnectorCallsProvider implements PageDataProvider {

    public static final String ID = "audit.connector-calls";
    private static final Pattern APPROVER = Pattern.compile("(?:^|\\s)approvedBy=(\\S+)");
    private static final Pattern VIA = Pattern.compile("(?:^|\\s)via=(\\S+)");
    private static final Map<String, List<String>> KINDS = Map.of(
            "read", List.of("CONNECTOR_READ", "CONNECTOR_READ_FAILED"),
            "write", List.of("CONNECTOR_WRITE", "CONNECTOR_WRITE_FAILED"),
            "test", List.of("CONNECTOR_TEST", "CONNECTOR_TEST_FAILED"));

    private final JdbcTemplate jdbc;
    private final WorkspaceAccess access;

    public ConnectorCallsProvider(JdbcTemplate jdbc, WorkspaceAccess access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @Override public String id() { return ID; }
    @Override public String label() { return "Connector calls (audit trail)"; }

    @Override
    public String description() {
        return "Connector reads, writes and tests with user, outcome and approver. Administrators see all connectors, "
                + "workspace owners those assigned to their workspaces.";
    }

    @Override
    public List<Column> columns() {
        return List.of(new Column("at", ColumnType.timestamp, "Time"), new Column("username", ColumnType.string, "User"),
                new Column("kind", ColumnType.string, "Kind"), new Column("outcome", ColumnType.string, "Outcome"),
                new Column("target", ColumnType.string, "Connector"), new Column("operation", ColumnType.string, "Operation"),
                new Column("via", ColumnType.string, "Via"), new Column("approvedBy", ColumnType.string, "Approved by"),
                new Column("details", ColumnType.string, "Details"));
    }

    @Override
    public List<PageProviderContract.Param> params() {
        return List.of(new PageProviderContract.Param("target", false, "Connector", null, 64),
                new PageProviderContract.Param("kind", false, "Kind", List.of("read", "write", "test"), 5),
                new PageProviderContract.Param("outcome", false, "Outcome", List.of("ok", "failed"), 6),
                new PageProviderContract.Param("days", false, "Days back (1-90, default 7)", null, 2));
    }

    @Override public Optional<String> unavailableReason() { return Optional.empty(); }

    @Override
    public Map<String, MaskType> personalColumns() {
        return Map.of("username", MaskType.NAME, "approvedBy", MaskType.NAME);
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit) {
        Set<String> targets = visibleTargets();
        String target = params.getOrDefault("target", "").trim();
        if (!target.isEmpty()) {
            if (targets != null && !targets.contains(target)) return new PageProviderContract.Rows(List.of(), false, ID);
            targets = Set.of(target);
        }
        var sql = new StringBuilder("SELECT \"timestamp\", username, action, entity_id, details FROM audit_log "
                + "WHERE entity_type = 'CONNECTOR_OPERATION' AND \"timestamp\" >= ?");
        var args = new ArrayList<Object>();
        args.add(Timestamp.from(Instant.now().minus(days(params.get("days")), ChronoUnit.DAYS)));
        String kind = params.getOrDefault("kind", "");
        List<String> actions = KINDS.getOrDefault(kind, KINDS.values().stream().flatMap(List::stream).toList());
        String outcome = params.getOrDefault("outcome", "");
        actions = actions.stream().filter(a -> outcome.isEmpty() || a.endsWith("_FAILED") == "failed".equals(outcome)).toList();
        sql.append(" AND action IN (").append(String.join(",", Collections.nCopies(actions.size(), "?"))).append(")");
        args.addAll(actions);
        if (targets != null) {
            var likes = new StringJoiner(" OR ", " AND (", ")");
            for (String t : targets) {
                likes.add("entity_id LIKE ? ESCAPE '!'");
                args.add("connector." + t.replace("!", "!!").replace("%", "!%").replace("_", "!_") + ".%");
            }
            sql.append(likes);
        }
        sql.append(" ORDER BY id DESC LIMIT ?");
        args.add(limit + 1);
        List<Map<String, Object>> rows = jdbc.query(sql.toString(), (rs, n) -> row(rs.getTimestamp(1),
                rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)), args.toArray());
        boolean more = rows.size() > limit;
        return new PageProviderContract.Rows(more ? rows.subList(0, limit) : rows, more, "Audit trail: connector calls");
    }

    /** null = every connector (administrator); otherwise the targets assigned to workspaces the user owns. */
    private Set<String> visibleTargets() {
        if (access.isAdmin()) return null;
        Set<Long> owned = access.ownedWorkspaces();
        if (owned.isEmpty()) {
            throw new PageProviderException(HttpStatus.FORBIDDEN, "pageProvider.connectorCalls.denied",
                    "Only administrators and workspace owners see connector calls");
        }
        var out = new TreeSet<String>();
        for (Long workspace : owned) {
            out.addAll(jdbc.queryForList("SELECT object_ref FROM workspace_global_assignments "
                    + "WHERE object_kind = ? AND workspace_id = ?", String.class, OwnedKind.CONNECTOR.name(), workspace));
        }
        return out;
    }

    private static Map<String, Object> row(Timestamp at, String user, String action, String operation, String details) {
        var row = new LinkedHashMap<String, Object>();
        row.put("at", at == null ? null : at.toInstant().toString());
        row.put("username", user);
        String bare = action == null ? "" : action.replace("CONNECTOR_", "").replace("_FAILED", "");
        row.put("kind", bare.toLowerCase(Locale.ROOT));
        row.put("outcome", action != null && action.endsWith("_FAILED") ? "failed" : "ok");
        String[] parts = operation == null ? new String[0] : operation.split("\\.", 3);
        row.put("target", parts.length == 3 ? parts[1] : "");
        row.put("operation", parts.length == 3 ? parts[2] : operation);
        row.put("via", group(VIA, details));
        row.put("approvedBy", group(APPROVER, details));
        row.put("details", details);
        return row;
    }

    private static String group(Pattern pattern, String text) {
        if (text == null) return null;
        Matcher m = pattern.matcher(text);
        return m.find() ? m.group(1) : null;
    }

    private static int days(String value) {
        try {
            return Math.max(1, Math.min(90, Integer.parseInt(value == null || value.isBlank() ? "7" : value.trim())));
        } catch (NumberFormatException e) {
            throw new PageProviderException(HttpStatus.BAD_REQUEST, "pageProvider.invalidParams", "days must be a number");
        }
    }
}
