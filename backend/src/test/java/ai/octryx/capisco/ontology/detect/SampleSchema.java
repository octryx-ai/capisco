package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.detect.SchemaSnapshot.Column;
import ai.octryx.capisco.ontology.detect.SchemaSnapshot.ForeignKey;
import ai.octryx.capisco.ontology.detect.SchemaSnapshot.Table;

import java.util.List;

/** A small shop schema as a catalog reader would return it: four keyed tables, a link table, events, reviews. */
final class SampleSchema {

    static final Table CUSTOMERS = new Table(null, "customers", List.of(new Column("id", "integer"),
            new Column("name", "character varying(100)"), new Column("country", "character(2)"),
            new Column("password_hash", "text")), List.of("id"), List.of());
    static final Table PRODUCTS = new Table(null, "products", List.of(new Column("id", "integer"),
            new Column("sku", "character varying(20)"), new Column("title", "text"),
            new Column("price", "numeric(10,2)")), List.of("id"), List.of(List.of("sku")));
    static final Table ORDERS = new Table(null, "orders", List.of(new Column("id", "integer"),
            new Column("customer_id", "integer"), new Column("order_number", "character varying(20)"),
            new Column("status", "text"), new Column("total", "numeric(12,2)"),
            new Column("created_at", "timestamp without time zone")), List.of("id"), List.of());
    static final Table ORDER_ITEMS = new Table(null, "order_items", List.of(new Column("id", "integer"),
            new Column("order_id", "integer"), new Column("product_id", "integer"),
            new Column("quantity", "integer")), List.of("id"), List.of());
    static final Table PRODUCT_TAGS = new Table(null, "product_tags", List.of(new Column("product_id", "integer"),
            new Column("tag_id", "integer")), List.of("product_id", "tag_id"), List.of());
    static final Table TAGS = new Table(null, "tags", List.of(new Column("id", "integer"),
            new Column("label", "text")), List.of("id"), List.of());
    static final Table ORDER_EVENTS = new Table(null, "order_events", List.of(new Column("order_id", "integer"),
            new Column("event_type", "text"), new Column("occurred_at", "timestamp with time zone")),
            List.of(), List.of());
    static final Table REVIEWS = new Table(null, "reviews", List.of(new Column("id", "integer"),
            new Column("customer_id", "integer"), new Column("rating", "integer")), List.of("id"), List.of());
    static final Table MIGRATIONS = new Table(null, "flyway_schema_history", List.of(new Column("version", "text")),
            List.of("version"), List.of());

    static SchemaSnapshot snapshot() {
        return new SchemaSnapshot(true,
                List.of(CUSTOMERS, PRODUCTS, ORDERS, ORDER_ITEMS, PRODUCT_TAGS, TAGS, ORDER_EVENTS, REVIEWS, MIGRATIONS),
                List.of(new ForeignKey(ORDERS, "customer_id", CUSTOMERS, "id"),
                        new ForeignKey(ORDER_ITEMS, "order_id", ORDERS, "id"),
                        new ForeignKey(ORDER_ITEMS, "product_id", PRODUCTS, "id"),
                        new ForeignKey(PRODUCT_TAGS, "product_id", PRODUCTS, "id"),
                        new ForeignKey(PRODUCT_TAGS, "tag_id", TAGS, "id"),
                        new ForeignKey(ORDER_EVENTS, "order_id", ORDERS, "id")));
    }

    private SampleSchema() {
    }
}
