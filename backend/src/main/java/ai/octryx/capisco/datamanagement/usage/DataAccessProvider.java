package ai.octryx.capisco.datamanagement.usage;

import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Column;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.ColumnType;
import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * Who may read a table in Capisco: the datasets whose table or query names it, their workspace, and the groups of
 * their access lists. Administrators see every dataset, builders those of their workspaces.
 */
@Component
public class DataAccessProvider implements PageDataProvider {

    public static final String ID = "data.access";

    private final JdbcTemplate jdbc;
    private final WorkspaceAccess access;

    public DataAccessProvider(JdbcTemplate jdbc, WorkspaceAccess access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @Override public String id() { return ID; }
    @Override public String label() { return "Who may read a table (datasets and access lists)"; }
    @Override public String description() { return "The datasets on a table with workspace and the groups that may read them."; }
    @Override public Optional<String> unavailableReason() { return Optional.empty(); }

    @Override
    public List<Column> columns() {
        return List.of(new Column("dataset", ColumnType.string, "Dataset"), new Column("workspace", ColumnType.string, "Workspace"),
                new Column("groups", ColumnType.string, "Groups that read it"), new Column("writers", ColumnType.string, "Groups that write it"),
                new Column("open", ColumnType.bool, "No access list yet"));
    }

    @Override
    public List<PageProviderContract.Param> params() {
        return List.of(new PageProviderContract.Param("table", true, "Table (as named in the dataset)", null, 200));
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit) {
        String table = params.getOrDefault("table", "").trim();
        if (!DataUsageProvider.TABLE.matcher(table).matches()) {
            throw new PageProviderException(HttpStatus.BAD_REQUEST, "pageProvider.dataAccess.table", "Not a table name");
        }
        Set<Long> builder = access.isAdmin() ? null : access.builderWorkspaces();
        if (builder != null && builder.isEmpty()) {
            throw new PageProviderException(HttpStatus.FORBIDDEN, "pageProvider.dataAccess.denied",
                    "Only administrators and the builders of a workspace see who may read its data");
        }
        List<Map<String, Object>> datasets = jdbc.queryForList("SELECT d.id, d.name, d.workspace_id, w.name AS workspace "
                + "FROM datasets d LEFT JOIN workspaces w ON w.id = d.workspace_id "
                + "WHERE POSITION(? IN COALESCE(d.table_name, '')) > 0 OR POSITION(? IN COALESCE(d.query, '')) > 0 ORDER BY d.name",
                table, table);
        var rows = new ArrayList<Map<String, Object>>();
        for (Map<String, Object> d : datasets) {
            Long ws = d.get("workspace_id") == null ? null : ((Number) d.get("workspace_id")).longValue();
            if (builder != null && (ws == null || !builder.contains(ws))) continue;
            var readers = new TreeSet<String>();
            var writers = new TreeSet<String>();
            jdbc.query("SELECT g.name, a.access_type FROM dataset_acl a JOIN app_groups g ON g.id = a.group_id WHERE a.dataset_id = ?",
                    rs -> {
                        readers.add(rs.getString(1));
                        if ("READ_WRITE".equals(rs.getString(2))) writers.add(rs.getString(1));
                    }, ((Number) d.get("id")).longValue());
            var row = new LinkedHashMap<String, Object>();
            row.put("dataset", d.get("name"));
            row.put("workspace", d.get("workspace") == null ? "Global" : d.get("workspace"));
            row.put("groups", String.join(", ", readers));
            row.put("writers", String.join(", ", writers));
            row.put("open", readers.isEmpty());
            rows.add(row);
            if (rows.size() > limit) break;
        }
        boolean more = rows.size() > limit;
        return new PageProviderContract.Rows(more ? rows.subList(0, limit) : rows, more, "Datasets on " + table);
    }
}
