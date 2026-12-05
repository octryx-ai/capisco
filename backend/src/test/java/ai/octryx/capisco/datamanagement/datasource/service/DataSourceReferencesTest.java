package ai.octryx.capisco.datamanagement.datasource.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Deleting a data source removes its query log, and is refused with names while something still uses it. */
class DataSourceReferencesTest {

    private JdbcTemplate jdbc;
    private DataSourceReferences references;

    @BeforeEach
    void schema() {
        jdbc = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:ds_refs_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1"));
        jdbc.execute("CREATE TABLE datasources (id BIGINT PRIMARY KEY, name VARCHAR(100))");
        jdbc.execute("CREATE TABLE query_logs (id BIGINT PRIMARY KEY, datasource_id BIGINT NOT NULL REFERENCES datasources(id))");
        jdbc.execute("CREATE TABLE datasets (id BIGINT PRIMARY KEY, name VARCHAR(100), datasource_id BIGINT REFERENCES datasources(id))");
        jdbc.execute("CREATE TABLE workflows (id BIGINT PRIMARY KEY, name VARCHAR(100), current_version INT, draft_version INT)");
        jdbc.execute("CREATE TABLE workflow_versions (id BIGINT PRIMARY KEY, workflow_id BIGINT, version INT, nodes_data VARCHAR(4000))");
        jdbc.execute("CREATE TABLE dataset_datasources (dataset_id BIGINT, datasource_id BIGINT)");
        jdbc.execute("CREATE TABLE housekeeping_dataset_rule (id BIGINT PRIMARY KEY, name VARCHAR(100), datasource_id BIGINT)");
        jdbc.execute("CREATE TABLE module_datasource_bindings (id BIGINT PRIMARY KEY, module_id VARCHAR(100), need_key VARCHAR(150), datasource_id BIGINT)");
        jdbc.update("INSERT INTO datasources VALUES (1, 'orders'), (2, 'archive'), (12, 'other')");
        jdbc.update("INSERT INTO query_logs VALUES (1, 1), (2, 1), (3, 2)");
        references = new DataSourceReferences(jdbc);
    }

    @Test
    @DisplayName("A data source with query log rows can be deleted; only its own rows go")
    void queryLogRowsDoNotBlockTheDeletion() {
        references.prepareDeletion(1);

        assertDoesNotThrow(() -> jdbc.update("DELETE FROM datasources WHERE id = 1"));
        assertEquals(List.of(3L), jdbc.queryForList("SELECT id FROM query_logs", Long.class));
    }

    @Test
    @DisplayName("Datasets, workflows, module bindings and housekeeping rules that use it refuse the deletion")
    void usersAreNamed() {
        jdbc.update("INSERT INTO datasets VALUES (1, 'Open orders', 2)");
        jdbc.update("INSERT INTO workflows VALUES (1, 'Close order', 3, NULL), (2, 'Old flow', 2, NULL), (3, 'Other', 1, NULL)");
        jdbc.update("INSERT INTO workflow_versions VALUES (1, 1, 3, '[{\"data\":{\"configuration\":{\"dataSourceId\": 2}}}]'),"
                + " (2, 2, 1, '[{\"data\":{\"configuration\":{\"dataSourceId\": 2}}}]'),"
                + " (3, 3, 1, '[{\"data\":{\"configuration\":{\"dataSourceId\": 12}}}]')");
        jdbc.update("INSERT INTO module_datasource_bindings VALUES (1, 'sample-module', 'main', 2)");
        jdbc.update("INSERT INTO datasets VALUES (2, 'Joined view', 12)");
        jdbc.update("INSERT INTO dataset_datasources VALUES (2, 2)");
        jdbc.update("INSERT INTO housekeeping_dataset_rule VALUES (1, 'Trim events', 2)");

        DataSourceReferences.DataSourceInUseException refused = assertThrows(
                DataSourceReferences.DataSourceInUseException.class, () -> references.prepareDeletion(2));

        assertEquals(List.of("dataset 'Joined view'", "dataset 'Open orders'", "workflow 'Close order'",
                "module binding 'sample-module / main'", "housekeeping rule 'Trim events'"), refused.getUsedBy());
        assertTrue(refused.getMessage().contains("Open orders"));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM query_logs WHERE datasource_id = 2", Integer.class),
                "a refused deletion keeps the log");
        assertTrue(references.usedBy(1).isEmpty(), "id 12 in a workflow does not count as id 1");
    }
}
