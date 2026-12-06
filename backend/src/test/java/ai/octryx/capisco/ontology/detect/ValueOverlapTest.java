package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.ontology.OntologyJson;
import ai.octryx.capisco.ontology.model.OntologyModel;
import ai.octryx.capisco.querymonitor.service.MonitoredJdbc;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CancellationException;

import static org.junit.jupiter.api.Assertions.*;

/** Value overlap on a real database: the rate is right, and no sampled value reaches the query log or the model. */
class ValueOverlapTest {

    /** What the query monitor would write to the query log: statement, bound values and error text. */
    private final List<String> logged = new ArrayList<>();
    private JdbcTemplate h2;
    private SourceQueries queries;
    private boolean cancelled;

    @BeforeEach
    void schema() {
        h2 = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:overlap" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", ""));
        h2.execute("CREATE TABLE \"customers\" (\"id\" INT PRIMARY KEY, \"name\" VARCHAR(40))");
        h2.execute("CREATE TABLE \"reviews\" (\"id\" INT PRIMARY KEY, \"customer_id\" INT, \"note\" VARCHAR(40))");
        for (int i = 1; i <= 20; i++) h2.update("INSERT INTO \"customers\" VALUES (?, ?)", 7000 + i, "Customer " + i);
        for (int i = 1; i <= 20; i++) h2.update("INSERT INTO \"reviews\" VALUES (?, ?, 'ok')", i, i <= 19 ? 7000 + i : 9999);
        QueryMonitorService monitor = new QueryMonitorService(null, null, null, null) {
            @Override
            public Running start(Long id, String name, String sql, Object[] params) {
                logged.add(sql + " " + java.util.Arrays.toString(params));
                return null;
            }

            @Override
            public void finish(Running running, Integer rows, Throwable error) {
                if (error != null) logged.add(String.valueOf(error.getMessage()));
            }
        };
        DataSource source = new DataSource();
        source.setId(1L);
        source.setName("shop");
        queries = new SourceQueries(h2, source, new MonitoredJdbc(monitor), monitor, () -> cancelled);
    }

    @Test
    void theRateIsTheShareOfSampledValuesFoundOnTheTarget() {
        Double rate = new ValueOverlap(queries, 10_000).rate(SampleSchema.REVIEWS, "customer_id", SampleSchema.CUSTOMERS, "id");
        assertEquals(0.95, rate, 0.0001);
    }

    @Test
    void theSampleIsBounded() {
        new ValueOverlap(queries, 5).rate(SampleSchema.REVIEWS, "customer_id", SampleSchema.CUSTOMERS, "id");
        assertTrue(logged.get(0).contains("LIMIT 5"), logged.get(0));
        assertTrue(logged.get(1).contains("IN (?, ?, ?, ?, ?)"), logged.get(1));
    }

    @Test
    void sampledValuesNeverReachTheQueryLogNorTheModel() {
        Double rate = new ValueOverlap(queries, 10_000).rate(SampleSchema.REVIEWS, "customer_id", SampleSchema.CUSTOMERS, "id");
        for (String line : logged) {
            assertFalse(line.matches(".*\\b70(0[1-9]|1[0-9]|20)\\b.*"), "a sampled key reached the log: " + line);
            assertTrue(line.endsWith("[]"), "bound values reached the log: " + line);
        }
        OntologyModel model = new SuggestionBuilder("shop", new ValueOverlap(queries, 10_000) {
            @Override
            public Double rate(SchemaSnapshot.Table s, String sc, SchemaSnapshot.Table t, String tc) {
                return rate;
            }
        }, 10).build(new SchemaSnapshot(true, List.of(SampleSchema.CUSTOMERS, SampleSchema.REVIEWS), List.of()));
        String stored = OntologyJson.write(model);
        assertTrue(stored.contains("\"matchRate\":0.95"), stored);
        assertFalse(stored.matches("(?s).*70(0[1-9]|1[0-9]|20).*"), "a sampled key reached the stored model");
    }

    @Test
    void aFailingSampleQueryLogsNoDriverTextThatCouldCarryValues() {
        SchemaSnapshot.Table missing = new SchemaSnapshot.Table(null, "nowhere", List.of(), List.of("id"), List.of());
        assertThrows(IllegalStateException.class, () ->
                new ValueOverlap(queries, 10).rate(SampleSchema.REVIEWS, "customer_id", missing, "id"));
        String error = logged.get(logged.size() - 1);
        assertTrue(error.startsWith("Value sample query failed"), error);
    }

    @Test
    void aCancelledRunStartsNoFurtherQuery() {
        cancelled = true;
        assertThrows(CancellationException.class, () ->
                new ValueOverlap(queries, 10).rate(SampleSchema.REVIEWS, "customer_id", SampleSchema.CUSTOMERS, "id"));
        assertTrue(logged.isEmpty());
    }

    @Test
    void capiscoTablesAreLeftOutOnlyOnCapiscosOwnDatabase() {
        SchemaSnapshot.Table users = new SchemaSnapshot.Table(null, "users", List.of(new SchemaSnapshot.Column("id", "int")), List.of("id"), List.of());
        SchemaSnapshot business = new SchemaSnapshot(true, List.of(users), List.of());
        assertEquals(1, TechnicalTables.without(business, Set.of("users")).tables().size());
        List<SchemaSnapshot.Table> own = new ArrayList<>(List.of(users));
        for (String marker : List.of("appbuilder_page", "datasets", "datasources")) {
            own.add(new SchemaSnapshot.Table(null, marker, List.of(new SchemaSnapshot.Column("id", "int")), List.of("id"), List.of()));
        }
        assertEquals(0, TechnicalTables.without(new SchemaSnapshot(true, own, List.of()), Set.of("users")).tables().size());
    }
}
