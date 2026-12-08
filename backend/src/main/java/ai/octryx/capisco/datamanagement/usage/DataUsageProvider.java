package ai.octryx.capisco.datamanagement.usage;

import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Column;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.ColumnType;
import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.privacy.MaskType;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Who queried a table through Capisco: per user the queries of the last days whose SQL names the table, how many
 * failed, when last and how long on average (from the query log). Administrators see every user, others themselves.
 */
@Component
public class DataUsageProvider implements PageDataProvider {

    public static final String ID = "data.usage";
    static final Pattern TABLE = Pattern.compile("[A-Za-z0-9_.`\\-]{2,200}");

    private final JdbcTemplate jdbc;
    private final WorkspaceAccess access;

    public DataUsageProvider(JdbcTemplate jdbc, WorkspaceAccess access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @Override public String id() { return ID; }
    @Override public String label() { return "Who queries a table (query log)"; }
    @Override public String description() { return "Per user: queries naming the table, failed, last, average time. Administrators see all users."; }
    @Override public Optional<String> unavailableReason() { return Optional.empty(); }
    @Override public Map<String, MaskType> personalColumns() { return Map.of("username", MaskType.NAME); }

    @Override
    public List<Column> columns() {
        return List.of(new Column("username", ColumnType.string, "User"), new Column("queries", ColumnType.number, "Queries"),
                new Column("failed", ColumnType.number, "Failed"), new Column("lastAt", ColumnType.timestamp, "Last query"),
                new Column("avgMs", ColumnType.number, "Average (ms)"));
    }

    @Override
    public List<PageProviderContract.Param> params() {
        return List.of(new PageProviderContract.Param("table", true, "Table (as named in the SQL)", null, 200),
                new PageProviderContract.Param("days", false, "Days back (1-90, default 30)", null, 2));
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit) {
        String table = params.getOrDefault("table", "").trim();
        if (!TABLE.matcher(table).matches()) {
            throw new PageProviderException(HttpStatus.BAD_REQUEST, "pageProvider.dataUsage.table", "Not a table name");
        }
        var sql = new StringBuilder("SELECT username, COUNT(*), SUM(CASE WHEN status <> 'SUCCESS' THEN 1 ELSE 0 END), "
                + "MAX(executed_at), AVG(execution_time) FROM query_logs WHERE executed_at >= ? AND POSITION(? IN query) > 0");
        var args = new ArrayList<Object>(List.of(Timestamp.from(Instant.now().minus(days(params.get("days")), ChronoUnit.DAYS)), table));
        if (!access.isAdmin()) {
            String me = access.username();
            if (me == null) throw new PageProviderException(HttpStatus.FORBIDDEN, "pageProvider.dataUsage.denied", "Sign in first");
            sql.append(" AND username = ?");
            args.add(me);
        }
        sql.append(" GROUP BY username ORDER BY COUNT(*) DESC LIMIT ?");
        args.add(limit + 1);
        List<Map<String, Object>> rows = jdbc.query(sql.toString(), (rs, n) -> {
            var row = new LinkedHashMap<String, Object>();
            row.put("username", rs.getString(1));
            row.put("queries", rs.getLong(2));
            row.put("failed", rs.getLong(3));
            Timestamp last = rs.getTimestamp(4);
            row.put("lastAt", last == null ? null : last.toInstant().toString());
            row.put("avgMs", Math.round(rs.getDouble(5)));
            return row;
        }, args.toArray());
        boolean more = rows.size() > limit;
        return new PageProviderContract.Rows(more ? rows.subList(0, limit) : rows, more, "Query log: who queried " + table);
    }

    static int days(String raw) {
        try {
            int d = raw == null || raw.isBlank() ? 30 : Integer.parseInt(raw.trim());
            return Math.max(1, Math.min(90, d));
        } catch (NumberFormatException e) {
            return 30;
        }
    }
}
