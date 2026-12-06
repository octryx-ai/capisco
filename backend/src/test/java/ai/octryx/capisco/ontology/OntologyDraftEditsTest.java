package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class OntologyDraftEditsTest {

    private static final OntologyModel STORED = suggested(OntologyFixtures.shop());

    private static OntologyModel suggested(OntologyModel model) {
        return new OntologyModel(model.objectTypes().stream()
                .map(t -> t.withDecision(SuggestionStatus.SUGGESTED, new Provenance(List.of("primary-key"), 1, null, null, null))).toList(),
                model.relations(), model.timeEvents());
    }

    @Test
    void renamesTitlesAndVisibilityAreTaken() {
        ObjectType customer = STORED.type("customer").orElseThrow();
        ObjectType edited = new ObjectType("customer", "Client", "Clients", "User", null, null, null, null, "country",
                "/appbuilder/7/view", List.of(new ObjectProperty("country", "Land", PropertyKind.COUNTRY, false, null)),
                null, null);
        OntologyModel result = OntologyDraftEdits.apply(STORED, new OntologyModel(List.of(edited), STORED.relations(), STORED.timeEvents()), "admin", "t1");
        ObjectType saved = result.type("customer").orElseThrow();
        assertEquals("Client", saved.name());
        assertEquals("country", saved.titleColumn());
        assertEquals("/appbuilder/7/view", saved.page());
        ObjectProperty country = saved.properties().stream().filter(p -> p.column().equals("country")).findFirst().orElseThrow();
        assertFalse(country.visible());
        assertEquals(PropertyKind.COUNTRY, country.kind());
        assertEquals(customer.datasetKey(), saved.datasetKey());
        assertEquals(customer.keyColumn(), saved.keyColumn());
    }

    @Test
    void theClientCannotAcceptOrForgeWhoConfirmed() {
        ObjectType forged = new ObjectType("customer", "Customer", "Customers", "Box", "other_dataset", "x", "x", "id",
                "no_such_column", null, List.of(), SuggestionStatus.ACCEPTED,
                new Provenance(List.of("manual"), 1, 1.0, "somebody", "t9"));
        OntologyModel result = OntologyDraftEdits.apply(STORED, new OntologyModel(List.of(forged), List.of(), List.of()), "admin", "t1");
        ObjectType saved = result.type("customer").orElseThrow();
        assertEquals(SuggestionStatus.SUGGESTED, saved.status());
        assertNull(saved.provenance().confirmedBy());
        assertEquals("customers", saved.datasetKey());
        assertEquals("name", saved.titleColumn(), "a title that is no property is ignored");
    }

    @Test
    void aHandMadeRelationIsAcceptedAndMarkedManual() {
        RelationType added = new RelationType(null, "customer", "order", "id", "customer_id", Cardinality.MANY_TO_ONE,
                null, null, null, null, "Latest orders", "Buyer", SuggestionStatus.REJECTED, null);
        List<RelationType> relations = new java.util.ArrayList<>(STORED.relations());
        relations.add(added);
        OntologyModel result = OntologyDraftEdits.apply(STORED, new OntologyModel(STORED.objectTypes(), relations, STORED.timeEvents()), "admin", "t1");
        RelationType saved = result.relations().get(result.relations().size() - 1);
        assertEquals("customer_latest_orders", saved.key());
        assertEquals(SuggestionStatus.ACCEPTED, saved.status());
        assertEquals(List.of("manual"), saved.provenance().signals());
        assertEquals("admin", saved.provenance().confirmedBy());
    }

    @Test
    void detectedRelationsStayWhenLeftOutAndManualOnesGo() {
        OntologyModel withManual = OntologyDraftEdits.apply(STORED, new OntologyModel(STORED.objectTypes(), List.of(
                new RelationType("hand", "customer", "order", "id", "customer_id", Cardinality.MANY_TO_ONE, null, null,
                        null, null, "A", "B", null, null)), STORED.timeEvents()), "admin", "t1");
        assertEquals(3, withManual.relations().size(), "the detected two stay, the manual one is added");
        OntologyModel without = OntologyDraftEdits.apply(withManual, new OntologyModel(STORED.objectTypes(), List.of(), STORED.timeEvents()), "admin", "t2");
        assertEquals(2, without.relations().size());
    }

    @Test
    void aTimeEventMovesAlongIsALinksOnly() {
        Provenance manual = new Provenance(List.of("manual"), 1, null, "admin", "t0");
        ObjectType sale = new ObjectType("sale", "Sale", "Sales", "box", null, null, null, "id", "id", null, List.of(),
                SuggestionStatus.ACCEPTED, manual, true, List.of());
        List<ObjectType> types = new java.util.ArrayList<>(STORED.objectTypes());
        types.add(sale);
        OntologyModel stored = new OntologyModel(types, STORED.relations(), STORED.timeEvents(), List.of(),
                List.of(new Specialization("order_is_sale", "order", "sale", SuggestionStatus.ACCEPTED, manual)));
        assertEquals("sale", moved(stored, "sale").objectType(), "up to the abstract super type");
        assertEquals("order", moved(stored, "customer").objectType(), "no is-a link to customer");
        OntologyModel rejected = new OntologyModel(types, STORED.relations(), STORED.timeEvents(), List.of(),
                List.of(new Specialization("order_is_sale", "order", "sale", SuggestionStatus.REJECTED, manual)));
        assertEquals("order", moved(rejected, "sale").objectType(), "a rejected is-a link does not count");
    }

    private static TimeEvent moved(OntologyModel stored, String objectType) {
        TimeEvent event = stored.timeEvents().get(0);
        TimeEvent edited = new TimeEvent(event.key(), event.name(), event.datasetKey(), event.dataSourceName(), event.table(),
                event.timeColumn(), objectType, event.objectColumn(), event.targetColumn(), event.titleColumn(),
                event.status(), event.provenance());
        return OntologyDraftEdits.apply(stored, new OntologyModel(stored.objectTypes(), stored.relations(), List.of(edited),
                stored.taxonomies(), stored.specializations()), "admin", "t1").timeEvents().get(0);
    }

    @Test
    void decisionsRecordWhoAndWhen() {
        OntologyModel accepted = OntologyDecisions.decide(STORED, "type", "order", SuggestionStatus.ACCEPTED, "admin", "t5");
        assertEquals("admin", accepted.type("order").orElseThrow().provenance().confirmedBy());
        assertEquals("t5", accepted.type("order").orElseThrow().provenance().confirmedAt());
        assertThrows(IllegalArgumentException.class, () ->
                OntologyDecisions.decide(STORED, "type", "nope", SuggestionStatus.ACCEPTED, "admin", "t5"));
    }

    @Test
    void onlyAnAddressInsideTheApplicationIsACustomPage() {
        assertEquals("/appbuilder/3/view", OntologyDraftEdits.page(" /appbuilder/3/view "));
        assertNull(OntologyDraftEdits.page("https://elsewhere.example/x"));
        assertNull(OntologyDraftEdits.page("//elsewhere.example/x"));
        assertNull(OntologyDraftEdits.page("javascript:alert(1)"));
    }
}
