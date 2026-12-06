package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.model.*;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class SuggestionBuilderTest {

    /** Overlap with fixed answers per source column, so no database is needed. */
    private static ValueOverlap overlap(double reviewsRate) {
        return new ValueOverlap(null, 10_000) {
            @Override
            public Double rate(SchemaSnapshot.Table source, String sourceColumn, SchemaSnapshot.Table target, String targetColumn) {
                return source.name().equals("reviews") && target.name().equals("customers") ? reviewsRate : 0.0;
            }
        };
    }

    private static OntologyModel detect(ValueOverlap overlap) {
        SchemaSnapshot snapshot = TechnicalTables.without(SampleSchema.snapshot(), Set.of());
        return new SuggestionBuilder("shop", overlap, 200).build(snapshot);
    }

    @Test
    void keyedTablesBecomeObjectTypesWithTitleKindsAndProvenance() {
        OntologyModel model = detect(overlap(1.0));
        assertEquals(List.of("customer", "product", "order", "order_item", "tag", "review"),
                model.objectTypes().stream().map(ObjectType::key).toList());
        ObjectType customer = model.type("customer").orElseThrow();
        assertEquals("customers", customer.table());
        assertEquals("id", customer.keyColumn());
        assertEquals("name", customer.titleColumn());
        assertEquals("Customers", customer.plural());
        assertEquals(List.of("primary-key"), customer.provenance().signals());
        assertEquals(SuggestionStatus.SUGGESTED, customer.status());
        ObjectProperty hash = customer.properties().stream().filter(p -> p.column().equals("password_hash")).findFirst().orElseThrow();
        assertFalse(hash.visible(), "a secret-looking column is hidden by default");
        assertEquals(PropertyKind.COUNTRY, customer.properties().get(2).kind());
        ObjectType order = model.type("order").orElseThrow();
        assertEquals("order_number", order.titleColumn());
        assertTrue(order.properties().stream().anyMatch(p -> p.column().equals("total") && p.kind() == PropertyKind.AMOUNT));
        assertTrue(order.properties().stream().anyMatch(p -> p.column().equals("created_at") && p.kind() == PropertyKind.TIME));
        assertTrue(order.properties().stream().anyMatch(p -> p.column().equals("status") && p.kind() == PropertyKind.STATUS));
    }

    @Test
    void technicalTablesAreLeftOut() {
        assertTrue(detect(overlap(1.0)).objectTypes().stream().noneMatch(t -> t.table().contains("flyway")));
    }

    @Test
    void foreignKeysBecomeManyToOneRelationsAndTheLinkTableManyToMany() {
        OntologyModel model = detect(overlap(1.0));
        RelationType customer = model.relations().stream()
                .filter(r -> r.sourceType().equals("order") && r.targetType().equals("customer")).findFirst().orElseThrow();
        assertEquals(Cardinality.MANY_TO_ONE, customer.cardinality());
        assertEquals("customer_id", customer.sourceColumn());
        assertEquals("Customer", customer.forwardName());
        assertEquals("Orders", customer.backwardName());
        assertEquals(List.of("foreign-key"), customer.provenance().signals());

        RelationType tags = model.relations().stream().filter(RelationType::manyToMany).findFirst().orElseThrow();
        assertEquals("product", tags.sourceType());
        assertEquals("tag", tags.targetType());
        assertEquals("product_tags", tags.linkTable());
        assertEquals("product_id", tags.linkSourceColumn());
        assertEquals("tag_id", tags.linkTargetColumn());
        assertTrue(model.type("product_tag").isEmpty(), "a link table is no object type");
    }

    @Test
    void aKeylessTableWithTimeAndReferenceBecomesATimeEvent() {
        TimeEvent events = detect(overlap(1.0)).timeEvents().get(0);
        assertEquals("order_events", events.table());
        assertEquals("occurred_at", events.timeColumn());
        assertEquals("order", events.objectType());
        assertEquals("order_id", events.objectColumn());
        assertEquals("event_type", events.titleColumn());
        assertTrue(events.provenance().signals().containsAll(List.of("no-key", "time-column", "foreign-key")));
    }

    @Test
    void aNamePatternReferenceIsConfirmedOnlyByNinetyPercentOverlap() {
        RelationType confirmed = detect(overlap(0.95)).relations().stream()
                .filter(r -> r.sourceType().equals("review")).findFirst().orElseThrow();
        assertEquals(List.of("name-pattern", "value-overlap"), confirmed.provenance().signals());
        assertEquals(0.95, confirmed.provenance().matchRate());
        assertTrue(confirmed.provenance().score() > 0.9);

        assertTrue(detect(overlap(0.85)).relations().stream().noneMatch(r -> r.sourceType().equals("review")),
                "below 90 percent overlap there is no suggestion");
    }

    @Test
    void withTheOverlapCheckOffANamePatternIsOfferedUnconfirmed() {
        RelationType unconfirmed = detect(null).relations().stream()
                .filter(r -> r.sourceType().equals("review")).findFirst().orElseThrow();
        assertEquals(List.of("name-pattern", "overlap-not-checked"), unconfirmed.provenance().signals());
        assertNull(unconfirmed.provenance().matchRate());
        assertTrue(unconfirmed.provenance().score() < 0.5);
    }

    @Test
    void theSourcesTenantColumnStartsHiddenAndNeverMakesTheTitle() {
        SchemaSnapshot.Table items = new SchemaSnapshot.Table(null, "order_items", List.of(
                new SchemaSnapshot.Column("id", "integer"), new SchemaSnapshot.Column("tenant_id", "text"),
                new SchemaSnapshot.Column("quantity", "integer")), List.of("id"), List.of());
        ObjectType type = new SuggestionBuilder("shop", null, 10, Set.of("TENANT_ID"))
                .build(new SchemaSnapshot(true, List.of(items), List.of())).objectTypes().get(0);
        assertEquals("id", type.titleColumn());
        assertFalse(type.properties().get(1).visible());
        assertTrue(type.properties().get(2).visible());
    }

    @Test
    void withoutDeclaredKeysAnIdColumnMakesTheKey() {
        SchemaSnapshot.Table events = new SchemaSnapshot.Table(null, "visits", List.of(
                new SchemaSnapshot.Column("visit_id", "UInt64"), new SchemaSnapshot.Column("page", "String")), List.of(), List.of());
        OntologyModel model = new SuggestionBuilder("warehouse", null, 10)
                .build(new SchemaSnapshot(false, List.of(events), List.of()));
        assertEquals("visit_id", model.objectTypes().get(0).keyColumn());
        assertEquals(List.of("name-key"), model.objectTypes().get(0).provenance().signals());
    }
}
