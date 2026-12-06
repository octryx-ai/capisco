package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.querymonitor.service.MonitoredJdbc;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A database without foreign keys (ClickHouse), on H2 through the real queries: a key column naming another table is
 * a shared key, a column named like a lookup table points at it once the values overlap, and a relation all subtypes of
 * a detected abstract type share becomes the abstract type's.
 */
class UndeclaredKeysDetectionTest {

    private static final SchemaSnapshot.Column ID = new SchemaSnapshot.Column("id", "integer");
    private static final SchemaSnapshot.Column NAME = new SchemaSnapshot.Column("name", "varchar");
    private static final SchemaSnapshot.Table CLASSES = table("asset_classes", List.of("code"),
            new SchemaSnapshot.Column("code", "varchar"), new SchemaSnapshot.Column("label", "varchar"));
    private static final SchemaSnapshot.Table ASSETS = table("assets", List.of(), ID, NAME,
            new SchemaSnapshot.Column("asset_class", "varchar"));
    private static final SchemaSnapshot.Table MACHINES = table("machines", List.of("asset_id"),
            new SchemaSnapshot.Column("asset_id", "integer"), new SchemaSnapshot.Column("power_kw", "numeric"));
    private static final SchemaSnapshot.Table DEPOTS = table("depots", List.of(), ID, NAME);
    private static final SchemaSnapshot.Table VANS = table("fleet_vans", List.of(), ID, NAME,
            new SchemaSnapshot.Column("plate", "varchar"), new SchemaSnapshot.Column("depot_id", "integer"),
            new SchemaSnapshot.Column("tracker", "varchar"));
    private static final SchemaSnapshot.Table TRAILERS = table("fleet_trailers", List.of(), ID, NAME,
            new SchemaSnapshot.Column("plate", "varchar"), new SchemaSnapshot.Column("depot_id", "integer"),
            new SchemaSnapshot.Column("tracker", "varchar"));
    private static final SchemaSnapshot SNAPSHOT = new SchemaSnapshot(false,
            List.of(CLASSES, ASSETS, MACHINES, DEPOTS, VANS, TRAILERS), List.of());

    private SourceQueries queries;

    private static SchemaSnapshot.Table table(String name, List<String> key, SchemaSnapshot.Column... columns) {
        return new SchemaSnapshot.Table(null, name, List.of(columns), key, List.of());
    }

    @BeforeEach
    void data() {
        JdbcTemplate h2 = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:undeclared" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", ""));
        h2.execute("CREATE TABLE \"asset_classes\" (\"code\" VARCHAR(20), \"label\" VARCHAR(40))");
        h2.execute("CREATE TABLE \"assets\" (\"id\" INT, \"name\" VARCHAR(40), \"asset_class\" VARCHAR(20))");
        h2.execute("CREATE TABLE \"machines\" (\"asset_id\" INT, \"power_kw\" DECIMAL(8,2))");
        h2.execute("CREATE TABLE \"depots\" (\"id\" INT, \"name\" VARCHAR(40))");
        for (String t : List.of("fleet_vans", "fleet_trailers")) {
            h2.execute("CREATE TABLE \"" + t + "\" (\"id\" INT, \"name\" VARCHAR(40), \"plate\" VARCHAR(20), \"depot_id\" INT, \"tracker\" VARCHAR(20))");
        }
        h2.update("INSERT INTO \"asset_classes\" VALUES ('production', 'Production'), ('transport', 'Transport')");
        for (int i = 1; i <= 12; i++) {
            h2.update("INSERT INTO \"assets\" VALUES (?, ?, ?)", i, "Asset " + i, i % 2 == 0 ? "production" : "transport");
        }
        for (int i = 1; i <= 6; i++) h2.update("INSERT INTO \"machines\" VALUES (?, 10)", i);
        h2.update("INSERT INTO \"depots\" VALUES (1, 'North'), (2, 'South')");
        for (int i = 1; i <= 4; i++) {
            h2.update("INSERT INTO \"fleet_vans\" VALUES (?, ?, ?, ?, ?)", 100 + i, "Van " + i, "P" + i, 1 + i % 2, "T" + i);
            h2.update("INSERT INTO \"fleet_trailers\" VALUES (?, ?, ?, ?, ?)", 200 + i, "Trailer " + i, "Q" + i, 1, "U" + i);
        }
        QueryMonitorService monitor = new QueryMonitorService(null, null, null, null) {
            @Override
            public Running start(Long id, String name, String sql, Object[] params) {
                return null;
            }
        };
        DataSource source = new DataSource();
        source.setId(1L);
        source.setName("plant");
        queries = new SourceQueries(h2, source, new MonitoredJdbc(monitor), monitor, () -> false);
    }

    private OntologyModel detect(ValueOverlap overlap) {
        SuggestionBuilder builder = new SuggestionBuilder("plant", overlap, 200, Set.of());
        return builder.withTaxonomies(new TaxonomyDetection("plant", queries, overlap == null ? 0 : 1000, builder.hiddenColumns()))
                .build(SNAPSHOT);
    }

    @Test
    void aKeyColumnNamingAnotherTableIsASharedKey() {
        OntologyModel model = detect(new ValueOverlap(queries, 1000));
        Specialization machine = model.specializations().stream().filter(s -> s.subType().equals("machine")).findFirst().orElseThrow();
        assertEquals("asset", machine.superType());
        assertEquals(List.of("shared-key"), machine.provenance().signals());
        assertEquals(0.7, machine.provenance().score(), 0.001, "found by name, not declared");
        assertTrue(model.relations().stream().noneMatch(r -> r.sourceType().equals("machine")), "the shared key is no relation");
        assertEquals(List.of("sorting-key"), model.type("machine").orElseThrow().provenance().signals());
    }

    @Test
    void aColumnNamedLikeALookupTablePointsAtItOnlyWhenTheValuesOverlap() {
        OntologyModel model = detect(new ValueOverlap(queries, 1000));
        RelationType classOf = model.relation("asset_asset_class").orElseThrow();
        assertEquals("code", classOf.targetColumn());
        assertEquals(TaxonomySource.Kind.LOOKUP, model.taxonomy("asset_class").orElseThrow().source().kind());
        assertEquals("Production", model.taxonomy("asset_class").orElseThrow().concept("production").orElseThrow().label());

        OntologyModel unchecked = detect(null);
        assertTrue(unchecked.relations().stream().noneMatch(r -> r.sourceColumn().equals("asset_class")),
                "without the overlap check a bare name is no reference");
    }

    @Test
    void aRelationEverySubtypeSharesBecomesTheAbstractTypes() {
        OntologyModel model = detect(new ValueOverlap(queries, 1000));
        ObjectType fleet = model.objectTypes().stream().filter(ObjectType::abstractType).findFirst().orElseThrow();
        List<RelationType> depots = model.relations().stream().filter(r -> r.targetType().equals("depot")).toList();
        assertEquals(1, depots.size(), depots.toString());
        assertEquals(fleet.key(), depots.get(0).sourceType());
        assertEquals("depot_id", depots.get(0).sourceColumn());
        assertTrue(depots.get(0).provenance().signals().contains("shared-columns"));
    }
}
