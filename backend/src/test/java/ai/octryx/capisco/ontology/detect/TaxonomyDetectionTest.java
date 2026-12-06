package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.ontology.detect.SchemaSnapshot.Column;
import ai.octryx.capisco.ontology.detect.SchemaSnapshot.ForeignKey;
import ai.octryx.capisco.ontology.detect.SchemaSnapshot.Table;
import ai.octryx.capisco.querymonitor.service.MonitoredJdbc;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Detection on a real database finds a parent_id tree, a lookup table and a few-values column as taxonomies, binds
 * the columns that point at them, and suggests is-a where a table's key is another table's key.
 */
class TaxonomyDetectionTest {

    private static final Table CATEGORIES = new Table(null, "categories", List.of(new Column("id", "integer"),
            new Column("name", "text"), new Column("parent_id", "integer")), List.of("id"), List.of());
    private static final Table PRODUCTS = new Table(null, "products", List.of(new Column("id", "integer"),
            new Column("name", "text"), new Column("category_id", "integer"), new Column("segment", "text")), List.of("id"), List.of());
    private static final Table ASSET_CLASSES = new Table(null, "asset_classes", List.of(new Column("code", "text"),
            new Column("label", "text")), List.of("code"), List.of());
    private static final Table ASSETS = new Table(null, "assets", List.of(new Column("id", "integer"),
            new Column("name", "text"), new Column("asset_class", "text")), List.of("id"), List.of());
    private static final Table MACHINES = new Table(null, "machines", List.of(new Column("id", "integer"),
            new Column("power_kw", "numeric")), List.of("id"), List.of());
    private static final SchemaSnapshot SNAPSHOT = new SchemaSnapshot(true,
            List.of(CATEGORIES, PRODUCTS, ASSET_CLASSES, ASSETS, MACHINES),
            List.of(new ForeignKey(CATEGORIES, "parent_id", CATEGORIES, "id"), new ForeignKey(PRODUCTS, "category_id", CATEGORIES, "id"),
                    new ForeignKey(ASSETS, "asset_class", ASSET_CLASSES, "code"), new ForeignKey(MACHINES, "id", ASSETS, "id")));

    private final List<String> logged = new ArrayList<>();
    private SourceQueries queries;
    private JdbcTemplate h2;

    @BeforeEach
    void data() {
        h2 = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:taxa" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", ""));
        h2.execute("CREATE TABLE \"categories\" (\"id\" INT PRIMARY KEY, \"name\" VARCHAR(40), \"parent_id\" INT)");
        h2.execute("CREATE TABLE \"products\" (\"id\" INT PRIMARY KEY, \"name\" VARCHAR(40), \"category_id\" INT, \"segment\" VARCHAR(20))");
        h2.execute("CREATE TABLE \"asset_classes\" (\"code\" VARCHAR(20) PRIMARY KEY, \"label\" VARCHAR(40))");
        h2.execute("CREATE TABLE \"assets\" (\"id\" INT PRIMARY KEY, \"name\" VARCHAR(40), \"asset_class\" VARCHAR(20))");
        h2.execute("CREATE TABLE \"machines\" (\"id\" INT PRIMARY KEY, \"power_kw\" DECIMAL(8,2))");
        h2.update("INSERT INTO \"categories\" VALUES (1, 'Home', NULL), (2, 'Lamps', 1), (3, 'Garden', NULL)");
        for (int i = 1; i <= 30; i++) {
            h2.update("INSERT INTO \"products\" VALUES (?, ?, ?, ?)", i, "Product " + i, 1 + i % 3, new String[]{"budget", "core", "premium"}[i % 3]);
        }
        h2.update("INSERT INTO \"asset_classes\" VALUES ('prod', 'Production'), ('trans', 'Transport')");
        QueryMonitorService monitor = new QueryMonitorService(null, null, null, null) {
            @Override
            public Running start(Long id, String name, String sql, Object[] params) {
                logged.add(sql + " " + java.util.Arrays.toString(params));
                return null;
            }
        };
        DataSource source = new DataSource();
        source.setId(1L);
        source.setName("shop");
        queries = new SourceQueries(h2, source, new MonitoredJdbc(monitor), monitor, () -> false);
    }

    private OntologyModel detect(int sampleSize) {
        return new SuggestionBuilder("shop", null, 10).withTaxonomies(new TaxonomyDetection("shop", queries, sampleSize, Set.of()))
                .build(SNAPSHOT);
    }

    @Test
    void aSelfReferencingTableBecomesAConceptTreeAndItsReferencesAreBound() {
        OntologyModel model = detect(1000);
        Taxonomy categories = model.taxonomy("category").orElseThrow();
        assertEquals(TaxonomySource.Kind.TREE, categories.source().kind());
        assertEquals(List.of("self-reference"), categories.provenance().signals());
        assertEquals(SuggestionStatus.SUGGESTED, categories.status());
        assertEquals("1", categories.concept("2").orElseThrow().parent());
        assertEquals("Lamps", categories.concept("2").orElseThrow().label());
        assertEquals("category", property(model, "product", "category_id").taxonomy());
    }

    @Test
    void aLookupTableAndAFewValuesColumnBecomeFlatTaxonomies() {
        OntologyModel model = detect(1000);
        Taxonomy classes = model.taxonomy("asset_class").orElseThrow();
        assertEquals(TaxonomySource.Kind.LOOKUP, classes.source().kind());
        assertEquals(List.of("prod", "trans"), classes.concepts().stream().map(Concept::code).toList());
        assertEquals("Production", classes.concept("prod").orElseThrow().label());
        assertEquals("asset_class", property(model, "asset", "asset_class").taxonomy());

        Taxonomy segments = model.taxonomy("product_segment").orElseThrow();
        assertEquals("Product segment", segments.name(), "a value list is named after its table");
        assertEquals(TaxonomySource.Kind.VALUES, segments.source().kind());
        assertEquals(List.of("budget", "core", "premium"), segments.concepts().stream().map(Concept::code).toList());
        assertEquals("product_segment", property(model, "product", "segment").taxonomy());
        assertNull(property(model, "product", "name").taxonomy(), "a name column is no classification");
        assertTrue(logged.stream().allMatch(line -> line.endsWith("[]")), "no value reaches the query log: " + logged);
    }

    @Test
    void withSamplingOffNoValueListIsSuggested() {
        OntologyModel model = detect(0);
        assertTrue(model.taxonomy("product_segment").isEmpty());
        assertTrue(model.taxonomy("category").isPresent(), "tables are still read as taxonomies");
    }

    @Test
    void aTableOfTenantRowsIsNoLookupAndACountryColumnIsNoValueList() {
        Table people = new Table(null, "people", List.of(new Column("id", "integer"), new Column("name", "text"),
                new Column("country", "character(2)"), new Column("tenant_id", "text")), List.of("id"), List.of());
        Table visits = new Table(null, "visits", List.of(new Column("id", "integer"), new Column("person_id", "integer")),
                List.of("id"), List.of());
        h2.execute("CREATE TABLE \"people\" (\"id\" INT PRIMARY KEY, \"name\" VARCHAR(40), \"country\" CHAR(2), \"tenant_id\" VARCHAR(4))");
        for (int i = 1; i <= 30; i++) h2.update("INSERT INTO \"people\" VALUES (?, ?, ?, 'A')", i, "Person " + i, i % 2 == 0 ? "NL" : "DE");
        OntologyModel model = new SuggestionBuilder("shop", null, 10, Set.of("tenant_id"))
                .withTaxonomies(new TaxonomyDetection("shop", queries, 1000, Set.of("tenant_id")))
                .build(new SchemaSnapshot(true, List.of(people, visits), List.of(new ForeignKey(visits, "person_id", people, "id"))));
        assertTrue(model.taxonomies().isEmpty(), model.taxonomies().toString());
    }

    @Test
    void constantColumnsReferencesPeopleAndLargeLookupsAreNoTaxonomies() {
        h2.execute("CREATE TABLE \"tickets\" (\"id\" INT PRIMARY KEY, \"source\" VARCHAR(10), \"approved_by\" VARCHAR(10),"
                + " \"rule_id\" VARCHAR(10), \"kind_code\" VARCHAR(4), \"channel\" VARCHAR(10))");
        h2.execute("CREATE TABLE \"codes\" (\"code\" VARCHAR(8) PRIMARY KEY, \"label\" VARCHAR(20))");
        for (int i = 1; i <= 300; i++) h2.update("INSERT INTO \"codes\" VALUES (?, ?)", "c" + i, "Code " + i);
        for (int i = 1; i <= 40; i++) h2.update("INSERT INTO \"tickets\" VALUES (?, 'import', ?, ?, ?, ?)", i, "u" + i % 3,
                "r" + i % 4, "c" + (1 + i % 3), i % 2 == 0 ? "mail" : "web");
        Table tickets = new Table(null, "tickets", List.of(new Column("id", "integer"), new Column("source", "text"),
                new Column("approved_by", "text"), new Column("rule_id", "text"), new Column("kind_code", "text"),
                new Column("channel", "text")), List.of("id"), List.of());
        Table codes = new Table(null, "codes", List.of(new Column("code", "text"), new Column("label", "text")), List.of("code"), List.of());
        OntologyModel model = new SuggestionBuilder("shop", null, 10).withTaxonomies(new TaxonomyDetection("shop", queries, 1000, Set.of()))
                .build(new SchemaSnapshot(true, List.of(tickets, codes), List.of(new ForeignKey(tickets, "kind_code", codes, "code"))));
        assertEquals(List.of("ticket_channel"), model.taxonomies().stream().map(Taxonomy::key).toList());
        assertEquals("warehouse", ai.octryx.capisco.ontology.OntologyNames.singular("warehouses"));
        assertEquals("class", ai.octryx.capisco.ontology.OntologyNames.singular("classes"));
    }

    @Test
    void aTableWhoseKeyIsAnotherTablesKeyExtendsItsType() {
        OntologyModel model = detect(1000);
        assertEquals(List.of("machine>asset"), model.specializations().stream().map(s -> s.subType() + ">" + s.superType()).toList());
        assertEquals(List.of("shared-key"), model.specializations().get(0).provenance().signals());
        assertTrue(model.relations().stream().noneMatch(r -> r.sourceType().equals("machine") && r.targetType().equals("asset")),
                "the shared key is no relation of its own");
    }

    @Test
    void tablesSharingTheirColumnsGetAnAbstractSuperType() {
        Table vans = new Table(null, "fleet_vans", List.of(new Column("id", "integer"), new Column("name", "text"),
                new Column("plate", "text"), new Column("bought_on", "date"), new Column("load_kg", "integer")), List.of("id"), List.of());
        Table trailers = new Table(null, "fleet_trailers", List.of(new Column("id", "integer"), new Column("name", "text"),
                new Column("plate", "text"), new Column("bought_on", "date")), List.of("id"), List.of());
        OntologyModel model = new SuggestionBuilder("shop", null, 10).build(new SchemaSnapshot(true, List.of(vans, trailers), List.of()));
        ObjectType fleet = model.type("fleet").orElseThrow();
        assertTrue(fleet.abstractType());
        assertEquals(List.of("name", "plate", "bought_on"), fleet.properties().stream().map(ObjectProperty::column).toList());
        assertEquals(2, model.specializations().stream().filter(s -> s.superType().equals("fleet")).count());

        DetectionMerge.Result again = DetectionMerge.merge(DetectionMerge.merge(OntologyModel.empty(), model, "shop").model(), model, "shop");
        assertEquals(0, again.newTypes() + again.newSpecializations(), "re-detection proposes nothing new");
    }

    private static ObjectProperty property(OntologyModel model, String type, String column) {
        return model.type(type).orElseThrow().properties().stream().filter(p -> p.column().equals(column)).findFirst().orElseThrow();
    }
}
