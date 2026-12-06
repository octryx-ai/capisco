package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.querymonitor.service.MonitoredJdbc;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.Set;

/**
 * Detection on a real ClickHouse, opt-in: set ONTOLOGY_LIVE_CLICKHOUSE_URL (jdbc:clickhouse://host:port/db) and
 * ONTOLOGY_LIVE_CLICKHOUSE_USER / _PASSWORD. Prints what detection suggests, for checking it against the data.
 */
class ClickHouseDetectionLiveTest {

    private SourceQueries queries;
    private DataSource source;

    @BeforeEach
    void connect() {
        String url = System.getenv("ONTOLOGY_LIVE_CLICKHOUSE_URL");
        Assumptions.assumeTrue(url != null && !url.isBlank(), "no live ClickHouse configured");
        source = new DataSource();
        source.setId(1L);
        source.setName("plant");
        source.setDriverClass("com.clickhouse.jdbc.ClickHouseDriver");
        source.setConnectionUrl(url);
        source.setDatabase(url.substring(url.lastIndexOf('/') + 1));
        DriverManagerDataSource jdbc = new DriverManagerDataSource(url, System.getenv("ONTOLOGY_LIVE_CLICKHOUSE_USER"),
                System.getenv("ONTOLOGY_LIVE_CLICKHOUSE_PASSWORD"));
        jdbc.setDriverClassName("com.clickhouse.jdbc.ClickHouseDriver");
        QueryMonitorService monitor = new QueryMonitorService(null, null, null, null) {
            @Override
            public Running start(Long id, String name, String sql, Object[] params) {
                return null;
            }
        };
        queries = new SourceQueries(new JdbcTemplate(jdbc), source, new MonitoredJdbc(monitor), monitor, () -> false);
    }

    @Test
    void detectsTypesTaxonomiesAndHierarchy() {
        SchemaSnapshot snapshot = CatalogReader.forSource(source.getDriverClass(), source.getConnectionUrl()).read(queries);
        SuggestionBuilder builder = new SuggestionBuilder("plant", new ValueOverlap(queries, 10_000), 200, Set.of("tenant_id"));
        OntologyModel model = builder.withTaxonomies(new TaxonomyDetection("plant", queries, 10_000, builder.hiddenColumns()))
                .build(snapshot);
        System.out.println("tables " + snapshot.tables().size() + ", queries " + queries.queriesRun());
        model.objectTypes().forEach(t -> System.out.println("type " + t.key() + " " + t.table() + (t.abstractType() ? " abstract" : "")
                + " key " + t.keyColumn() + " title " + t.titleColumn() + " " + t.properties().stream()
                .map(p -> p.column() + (p.taxonomy() == null ? "" : ":" + p.taxonomy())).toList()));
        model.relations().forEach(r -> System.out.println("relation " + r.key() + " " + r.sourceType() + "." + r.sourceColumn()
                + " -> " + r.targetType() + "." + r.targetColumn() + " " + r.provenance().signals()));
        model.timeEvents().forEach(e -> System.out.println("event " + e.key() + " " + e.objectType() + " " + e.objectColumn()));
        model.taxonomies().forEach(x -> System.out.println("taxonomy " + x.key() + " " + x.source().kind() + " "
                + x.concepts().stream().map(Concept::code).toList()));
        model.specializations().forEach(s -> System.out.println("is-a " + s.subType() + " -> " + s.superType() + " "
                + s.provenance().signals()));
    }
}
