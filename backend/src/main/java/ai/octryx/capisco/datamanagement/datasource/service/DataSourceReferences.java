package ai.octryx.capisco.datamanagement.datasource.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** What still uses a data source (datasets, workflows, module bindings, housekeeping rules) and its query log. */
@Service
public class DataSourceReferences {

    /** Thrown when a data source cannot be deleted; the message names every user. */
    public static class DataSourceInUseException extends IllegalStateException {
        private final List<String> usedBy;

        DataSourceInUseException(List<String> usedBy) {
            super("The data source is still used by " + String.join(", ", usedBy));
            this.usedBy = List.copyOf(usedBy);
        }

        public List<String> getUsedBy() {
            return usedBy;
        }
    }

    private static final String WORKFLOW_NODES = "SELECT w.name, cast(v.nodes_data as varchar) FROM workflows w "
            + "JOIN workflow_versions v ON v.workflow_id = w.id "
            + "AND (v.version = w.current_version OR v.version = w.draft_version) ORDER BY w.name";

    private final JdbcTemplate jdbc;

    public DataSourceReferences(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Readable names of everything that uses the data source; empty when it can be deleted. */
    public List<String> usedBy(long dataSourceId) {
        List<String> users = new ArrayList<>();
        jdbc.queryForList("SELECT name FROM datasets WHERE datasource_id = ? OR id IN "
                        + "(SELECT dataset_id FROM dataset_datasources WHERE datasource_id = ?) ORDER BY name",
                        String.class, dataSourceId, dataSourceId)
                .forEach(name -> users.add("dataset '" + name + "'"));
        Pattern reference = Pattern.compile("\"data[sS]ource[iI]d\"\\s*:\\s*\"?" + dataSourceId + "(?![0-9])");
        jdbc.query(WORKFLOW_NODES, row -> {
            String nodes = row.getString(2);
            String label = "workflow '" + row.getString(1) + "'";
            if (nodes != null && reference.matcher(nodes).find() && !users.contains(label)) {
                users.add(label);
            }
        });
        jdbc.queryForList("SELECT module_id || ' / ' || need_key FROM module_datasource_bindings "
                        + "WHERE datasource_id = ? ORDER BY module_id, need_key", String.class, dataSourceId)
                .forEach(binding -> users.add("module binding '" + binding + "'"));
        jdbc.queryForList("SELECT name FROM housekeeping_dataset_rule WHERE datasource_id = ? ORDER BY name",
                        String.class, dataSourceId)
                .forEach(rule -> users.add("housekeeping rule '" + rule + "'"));
        return users;
    }

    /** Refuses the deletion if anything uses the data source, otherwise removes its query log rows. */
    public void prepareDeletion(long dataSourceId) {
        List<String> users = usedBy(dataSourceId);
        if (!users.isEmpty()) {
            throw new DataSourceInUseException(users);
        }
        jdbc.update("DELETE FROM query_logs WHERE datasource_id = ?", dataSourceId);
    }
}
