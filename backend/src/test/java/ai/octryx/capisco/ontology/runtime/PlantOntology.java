package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * A plant with a type hierarchy and a taxonomy: machines and lines are assets (sharing the asset key), vehicles and
 * trailers are fleet items (an abstract type over shared columns), and asset classes classify assets and fleet items.
 */
final class PlantOntology {

    static final Map<String, DatasetRef> DATASETS = Map.of(
            "assets", ref(1, "assets", "id", "integer", "name", "varchar", "asset_class", "varchar", "status", "varchar", "tenant_id", "varchar"),
            "machines", ref(2, "machines", "id", "integer", "power_kw", "numeric", "tenant_id", "varchar"),
            "lines", ref(3, "lines", "id", "integer", "length_m", "numeric", "tenant_id", "varchar"),
            "vehicles", ref(4, "vehicles", "id", "integer", "name", "varchar", "plate", "varchar", "asset_class", "varchar", "tenant_id", "varchar"),
            "trailers", ref(5, "trailers", "id", "integer", "name", "varchar", "plate", "varchar", "asset_class", "varchar", "tenant_id", "varchar"),
            "maintenance_orders", ref(6, "maintenance_orders", "id", "integer", "asset_id", "integer", "title", "varchar", "tenant_id", "varchar"),
            "asset_events", ref(7, "asset_events", "asset_id", "integer", "occurred_at", "timestamp", "event_type", "varchar", "tenant_id", "varchar"));

    private static final Provenance OK = new Provenance(List.of("manual"), 1.0, null, "root", "t0");

    static final Taxonomy ASSET_CLASSES = new Taxonomy("asset_class", "Asset classes", null, List.of(
            new Concept("equipment", "Equipment", List.of(), null, null),
            new Concept("production", "Production", List.of("Prod"), null, "equipment"),
            new Concept("transport", "Transport", List.of(), null, null)), null, SuggestionStatus.ACCEPTED, OK);

    static void schema(TenantRowsOnH2 db) {
        db.h2.execute("CREATE TABLE assets (id INT PRIMARY KEY, name VARCHAR(40), asset_class VARCHAR(20), status VARCHAR(20), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE machines (id INT PRIMARY KEY, power_kw DECIMAL(8,2), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE lines (id INT PRIMARY KEY, length_m DECIMAL(8,2), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE vehicles (id INT PRIMARY KEY, name VARCHAR(40), plate VARCHAR(20), asset_class VARCHAR(20), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE trailers (id INT PRIMARY KEY, name VARCHAR(40), plate VARCHAR(20), asset_class VARCHAR(20), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE maintenance_orders (id INT PRIMARY KEY, asset_id INT, title VARCHAR(40), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE asset_events (asset_id INT, occurred_at TIMESTAMP, event_type VARCHAR(20), tenant_id VARCHAR(8))");
        db.h2.update("INSERT INTO assets VALUES (1, 'Press 1', 'production', 'running', 'A'), (2, 'Line North', 'Production', 'idle', 'A'),"
                + " (3, 'Press B', 'Prod', 'running', 'B'), (4, 'Forklift', 'equipment', 'running', 'A'), (5, 'Crate', 'unknown', 'idle', 'A')");
        db.h2.update("INSERT INTO machines VALUES (1, 55.0, 'A'), (3, 40.0, 'B'), (4, 10.0, 'A')");
        db.h2.update("INSERT INTO lines VALUES (2, 120.0, 'A')");
        db.h2.update("INSERT INTO vehicles VALUES (10, 'Van 1', 'P-1', 'transport', 'A'), (11, 'Van B', 'P-2', 'transport', 'B')");
        db.h2.update("INSERT INTO trailers VALUES (20, 'Trailer 1', 'P-9', 'transport', 'A')");
        db.h2.update("INSERT INTO maintenance_orders VALUES (100, 1, 'Replace seal', 'A'), (101, 1, 'Foreign', 'B')");
        db.h2.update("INSERT INTO asset_events VALUES (1, TIMESTAMP '2026-03-01 08:00:00', 'started', 'A'),"
                + " (1, TIMESTAMP '2026-03-02 08:00:00', 'tampered', 'B')");
    }

    static OntologyModel model() {
        List<ObjectType> types = List.of(
                type("asset", "assets", "name", false, prop("name", PropertyKind.TEXT, null),
                        prop("asset_class", PropertyKind.TEXT, "asset_class"), prop("status", PropertyKind.STATUS, null)),
                type("machine", "machines", "id", false, prop("power_kw", PropertyKind.AMOUNT, null)),
                type("line", "lines", "id", false, prop("length_m", PropertyKind.AMOUNT, null)),
                type("fleet_item", null, "name", true, prop("name", PropertyKind.TEXT, null), prop("plate", PropertyKind.TEXT, null),
                        prop("asset_class", PropertyKind.TEXT, "asset_class")),
                type("vehicle", "vehicles", "id", false),
                type("trailer", "trailers", "id", false),
                type("maintenance", "maintenance_orders", "title", false, prop("title", PropertyKind.TEXT, null),
                        prop("asset_id", PropertyKind.KEY, null)));
        List<RelationType> relations = List.of(new RelationType("maintenance_asset", "maintenance", "asset", "asset_id", "id",
                Cardinality.MANY_TO_ONE, null, null, null, null, "Asset", "Maintenance orders", SuggestionStatus.ACCEPTED, OK));
        List<TimeEvent> events = List.of(new TimeEvent("asset_events", "Asset events", "asset_events", "plant", "asset_events",
                "occurred_at", "asset", "asset_id", "id", "event_type", SuggestionStatus.ACCEPTED, OK));
        List<Specialization> links = List.of(link("machine", "asset"), link("line", "asset"),
                link("vehicle", "fleet_item"), link("trailer", "fleet_item"));
        return new OntologyModel(types, relations, events, List.of(ASSET_CLASSES), links);
    }

    static VisibleOntology visible() {
        return OntologyRuntime.filter("plant", model(), key -> Optional.ofNullable(DATASETS.get(key)), id -> true);
    }

    private static ObjectType type(String key, String dataset, String title, boolean isAbstract, ObjectProperty... properties) {
        return new ObjectType(key, ai.octryx.capisco.ontology.OntologyNames.label(key), ai.octryx.capisco.ontology.OntologyNames.label(key) + "s",
                "box", dataset, isAbstract ? null : "plant", dataset, "id", title, null, List.of(properties),
                SuggestionStatus.ACCEPTED, OK, isAbstract, List.of(new ObjectAction("inspect", "Inspect", "Inspect " + key, null)));
    }

    private static ObjectProperty prop(String column, PropertyKind kind, String taxonomy) {
        return new ObjectProperty(column, ai.octryx.capisco.ontology.OntologyNames.label(column), kind, true, null, taxonomy);
    }

    private static Specialization link(String sub, String sup) {
        return new Specialization(sub + "_is_" + sup, sub, sup, SuggestionStatus.ACCEPTED, OK);
    }

    private static DatasetRef ref(long id, String table, String... columns) {
        Map<String, String> types = new java.util.LinkedHashMap<>();
        for (int i = 0; i < columns.length; i += 2) types.put(columns[i], columns[i + 1]);
        return new DatasetRef(id, table, table, null, types);
    }

    private PlantOntology() {
    }
}
