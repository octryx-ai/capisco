package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.OntologyValidation;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static ai.octryx.capisco.ontology.runtime.PlantOntology.OK;
import static ai.octryx.capisco.ontology.runtime.PlantOntology.prop;
import static ai.octryx.capisco.ontology.runtime.PlantOntology.ref;
import static ai.octryx.capisco.ontology.runtime.PlantOntology.type;
import static org.junit.jupiter.api.Assertions.*;

/**
 * An abstract type carries relations and time events of its own: the abstract fleet item belongs to a depot, is
 * inspected and makes trips, and vehicles and trailers inherit all three, within the tenant.
 */
class AbstractTypeEndsTest {

    private final TenantRowsOnH2 db = new TenantRowsOnH2();
    private final Map<String, DatasetRef> datasets = new HashMap<>(PlantOntology.DATASETS);
    private OntologyModel model;
    private VisibleOntology ontology;

    @BeforeEach
    void setUp() {
        PlantOntology.schema(db);
        for (String table : List.of("vehicles", "trailers")) {
            db.h2.execute("ALTER TABLE " + table + " ADD COLUMN depot_id INT");
            db.h2.execute("ALTER TABLE " + table + " ADD COLUMN tracker_id VARCHAR(10)");
        }
        db.h2.update("UPDATE vehicles SET depot_id = CASE id WHEN 10 THEN 1 ELSE 2 END, tracker_id = 'T' || id");
        db.h2.update("UPDATE trailers SET depot_id = 1, tracker_id = 'T' || id");
        db.h2.execute("CREATE TABLE depots (id INT PRIMARY KEY, name VARCHAR(40), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE inspections (id INT PRIMARY KEY, item_id INT, note VARCHAR(40), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE fleet_trips (tracker_id VARCHAR(10), started_at TIMESTAMP, route VARCHAR(20), tenant_id VARCHAR(8))");
        db.h2.update("INSERT INTO depots VALUES (1, 'North depot', 'A'), (2, 'South depot', 'B')");
        db.h2.update("INSERT INTO inspections VALUES (500, 20, 'Brakes checked', 'A')");
        db.h2.update("INSERT INTO fleet_trips VALUES ('T10', TIMESTAMP '2026-04-01 08:00:00', 'Route 1', 'A'),"
                + " ('T10', TIMESTAMP '2026-04-02 08:00:00', 'Foreign', 'B'), ('T20', TIMESTAMP '2026-04-03 08:00:00', 'Route 9', 'A')");
        String[] fleet = {"id", "integer", "name", "varchar", "plate", "varchar", "asset_class", "varchar", "depot_id", "integer",
                "tracker_id", "varchar", "tenant_id", "varchar"};
        datasets.put("vehicles", ref(4, "vehicles", fleet));
        datasets.put("trailers", ref(5, "trailers", fleet));
        datasets.put("depots", ref(8, "depots", "id", "integer", "name", "varchar", "tenant_id", "varchar"));
        datasets.put("inspections", ref(9, "inspections", "id", "integer", "item_id", "integer", "note", "varchar", "tenant_id", "varchar"));
        datasets.put("fleet_trips", ref(10, "fleet_trips", "tracker_id", "varchar", "started_at", "timestamp", "route", "varchar",
                "tenant_id", "varchar"));
        model = withFleetEnds(PlantOntology.model());
        ontology = OntologyRuntime.filter("plant", model, key -> Optional.ofNullable(datasets.get(key)), id -> true);
        db.signInToTenant("A");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private static OntologyModel withFleetEnds(OntologyModel plant) {
        List<ObjectType> types = new ArrayList<>(plant.objectTypes());
        types.add(type("depot", "depots", "name", false, prop("name", PropertyKind.TEXT, null)));
        types.add(type("inspection", "inspections", "note", false, prop("note", PropertyKind.TEXT, null)));
        List<RelationType> relations = new ArrayList<>(plant.relations());
        relations.add(new RelationType("fleet_depot", "fleet_item", "depot", "depot_id", "id", Cardinality.MANY_TO_ONE,
                null, null, null, null, "Depot", "Fleet items", SuggestionStatus.ACCEPTED, OK));
        relations.add(new RelationType("inspection_item", "inspection", "fleet_item", "item_id", "id", Cardinality.MANY_TO_ONE,
                null, null, null, null, "Inspected item", "Inspections", SuggestionStatus.ACCEPTED, OK));
        List<TimeEvent> events = new ArrayList<>(plant.timeEvents());
        events.add(new TimeEvent("fleet_trips", "Trips", "fleet_trips", "plant", "fleet_trips", "started_at", "fleet_item",
                "tracker_id", "tracker_id", "route", SuggestionStatus.ACCEPTED, OK));
        return new OntologyModel(types, relations, events, plant.taxonomies(), plant.specializations());
    }

    private ObjectView view(String type, String id) {
        return new ObjectViews(null, db.rows()).view(ontology, type, id);
    }

    private static RelatedObjects relation(ObjectView view, String key) {
        return view.relations().stream().filter(r -> r.relation().equals(key)).findFirst().orElseThrow();
    }

    @Test
    void anAbstractTypeMayCarryRelationsAndTimeEventsWhoseColumnsItsSubtypesShare() {
        assertEquals(List.of(), OntologyValidation.problems(model, key -> Optional.ofNullable(datasets.get(key))));
        datasets.put("trailers", ref(5, "trailers", "id", "integer", "name", "varchar", "plate", "varchar", "asset_class", "varchar"));
        List<String> problems = OntologyValidation.problems(model, key -> Optional.ofNullable(datasets.get(key)));
        assertTrue(problems.contains("Relation 'fleet_depot' (subtype 'trailer'): source column 'depot_id' is not a column of dataset 'trailers'"),
                problems.toString());
        assertTrue(problems.stream().anyMatch(p -> p.startsWith("Time event 'fleet_trips' (subtype 'trailer'): target column")), problems.toString());
    }

    @Test
    void aSubtypeInheritsTheRelationsAndTimeEventsOfItsAbstractSuperType() {
        ObjectView van = view("vehicle", "10");
        assertEquals(List.of("1:North depot"), relation(van, "fleet_depot").items().stream().map(i -> i.id() + ":" + i.title()).toList());
        assertEquals(List.of("Route 1"), van.timeline().stream().map(e -> String.valueOf(e.title())).toList(), "the B trip is hidden");
        assertTrue(relation(van, "inspection_item").items().isEmpty());

        ObjectView trailer = view("fleet_item", "20");
        assertEquals("trailer", trailer.type().key());
        assertEquals(List.of("500:Brakes checked"), relation(trailer, "inspection_item").items().stream()
                .map(i -> i.id() + ":" + i.title()).toList());
        assertEquals(List.of("Route 9"), trailer.timeline().stream().map(e -> String.valueOf(e.title())).toList());
    }

    @Test
    void theOtherEndListsTheSubtypesAsThemselves() {
        RelatedObjects fleet = relation(view("depot", "1"), "fleet_depot");
        assertEquals("backward", fleet.direction());
        assertEquals(List.of("vehicle:10:Van 1", "trailer:20:Trailer 1"), fleet.items().stream()
                .map(i -> i.type() + ":" + i.id() + ":" + i.title()).toList());
        assertEquals(2, fleet.total(), "vehicle 11 belongs to tenant B");

        RelatedObjects inspected = relation(view("inspection", "500"), "inspection_item");
        assertEquals(List.of("trailer:20:Trailer 1"), inspected.items().stream().map(i -> i.type() + ":" + i.id() + ":" + i.title()).toList());

        RelationType depot = ontology.relation("fleet_depot").orElseThrow();
        RelatedObjects one = new RelatedObjectsReader(ontology, ontology.hierarchy(), db.rows()).read(depot, false, Map.of("id", 1), 1);
        assertEquals(1, one.items().size());
        assertTrue(one.more());
        assertEquals(2, one.total());
    }

    @Test
    void gridsLinkTheAbstractRelationsColumnOnEachSubtypesDataset() {
        assertEquals("depot", ObjectLinks.forDataset(ontology, 5L).get("depot_id").type());
        assertEquals("fleet_item", ObjectLinks.forDataset(ontology, 9L).get("item_id").type());
    }
}
