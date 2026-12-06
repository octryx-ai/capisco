package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;

import java.util.List;
import java.util.Map;

/** An accepted shop ontology on four datasets, for the version, validation and runtime tests. */
public final class OntologyFixtures {

    public static final DatasetRef CUSTOMERS = new DatasetRef(1L, "customers", "customers", null,
            Map.of("id", "integer", "name", "varchar", "country", "char", "tenant_id", "varchar"));
    public static final DatasetRef ORDERS = new DatasetRef(2L, "orders", "orders", null,
            Map.of("id", "integer", "customer_id", "integer", "order_number", "varchar", "total", "numeric", "tenant_id", "varchar"));
    public static final DatasetRef ORDER_EVENTS = new DatasetRef(3L, "order_events", "order_events", null,
            Map.of("order_id", "integer", "event_type", "varchar", "occurred_at", "timestamp", "tenant_id", "varchar"));
    public static final DatasetRef PRODUCT_TAGS = new DatasetRef(4L, "product_tags", "product_tags", null,
            Map.of("product_id", "integer", "tag_id", "integer", "tenant_id", "varchar"));
    public static final DatasetRef PRODUCTS = new DatasetRef(5L, "products", "products", null,
            Map.of("id", "integer", "title", "varchar", "tenant_id", "varchar"));
    public static final DatasetRef TAGS = new DatasetRef(6L, "tags", "tags", null,
            Map.of("id", "integer", "label", "varchar", "tenant_id", "varchar"));

    public static final Map<String, DatasetRef> DATASETS = Map.of("customers", CUSTOMERS, "orders", ORDERS,
            "order_events", ORDER_EVENTS, "product_tags", PRODUCT_TAGS, "products", PRODUCTS, "tags", TAGS);

    private static final Provenance FK = new Provenance(List.of("foreign-key"), 1.0, null, "admin", "t0");

    public static ObjectType type(String key, String dataset, String title, String... visible) {
        List<ObjectProperty> properties = java.util.Arrays.stream(visible)
                .map(c -> new ObjectProperty(c, OntologyNames.label(c), PropertyKind.TEXT, true, null)).toList();
        return new ObjectType(key, OntologyNames.label(key), OntologyNames.label(key) + "s", "Box", dataset, "shop",
                dataset, "id", title, null, properties, SuggestionStatus.ACCEPTED, FK);
    }

    public static OntologyModel shop() {
        return new OntologyModel(
                List.of(type("customer", "customers", "name", "name", "country"),
                        type("order", "orders", "order_number", "order_number", "total"),
                        type("product", "products", "title", "title"),
                        type("tag", "tags", "label", "label")),
                List.of(new RelationType("order_customer", "order", "customer", "customer_id", "id",
                                Cardinality.MANY_TO_ONE, null, null, null, null, "Customer", "Orders",
                                SuggestionStatus.ACCEPTED, FK),
                        new RelationType("product_tags", "product", "tag", "id", "id", Cardinality.MANY_TO_MANY,
                                "product_tags", "product_tags", "product_id", "tag_id", "Tags", "Products",
                                SuggestionStatus.ACCEPTED, FK)),
                List.of(new TimeEvent("order_events", "Order events", "order_events", "shop", "order_events",
                        "occurred_at", "order", "order_id", "id", "event_type", SuggestionStatus.ACCEPTED, FK)));
    }

    private OntologyFixtures() {
    }
}
