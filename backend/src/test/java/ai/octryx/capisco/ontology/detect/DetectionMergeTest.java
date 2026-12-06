package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.OntologyDecisions;
import ai.octryx.capisco.ontology.model.*;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class DetectionMergeTest {

    private static OntologyModel detected() {
        return new SuggestionBuilder("shop", null, 10).build(TechnicalTables.without(SampleSchema.snapshot(), Set.of()));
    }

    @Test
    void aFirstDetectionAddsEverythingAsSuggestions() {
        DetectionMerge.Result result = DetectionMerge.merge(OntologyModel.empty(), detected(), "shop");
        assertEquals(6, result.newTypes());
        assertTrue(result.newRelations() > 0);
        assertEquals(1, result.newTimeEvents());
    }

    @Test
    void reDetectingKeepsDecisionsAndProposesOnlyDifferences() {
        OntologyModel first = DetectionMerge.merge(OntologyModel.empty(), detected(), "shop").model();
        OntologyModel decided = OntologyDecisions.decide(first, "type", "customer", SuggestionStatus.ACCEPTED, "admin", "t1");
        decided = OntologyDecisions.decide(decided, "type", "tag", SuggestionStatus.REJECTED, "admin", "t1");

        DetectionMerge.Result again = DetectionMerge.merge(decided, detected(), "shop");
        assertEquals(0, again.newTypes(), "nothing new in the source, nothing new proposed");
        assertEquals(0, again.newRelations());
        assertEquals(0, again.newTimeEvents());
        ObjectType customer = again.model().type("customer").orElseThrow();
        assertEquals(SuggestionStatus.ACCEPTED, customer.status());
        assertEquals("admin", customer.provenance().confirmedBy());
        assertEquals(SuggestionStatus.REJECTED, again.model().type("tag").orElseThrow().status());
        assertTrue(again.model().relations().stream().noneMatch(r -> r.status() == SuggestionStatus.SUGGESTED
                && (r.sourceType().equals("tag") || r.targetType().equals("tag"))), "no suggestions for a rejected type");
    }

    @Test
    void aNewTableIsTheOnlyNewSuggestionAndADecidedTableThatVanishedIsMarked() {
        OntologyModel first = DetectionMerge.merge(OntologyModel.empty(), detected(), "shop").model();
        OntologyModel decided = OntologyDecisions.decide(first, "type", "review", SuggestionStatus.ACCEPTED, "admin", "t1");
        SchemaSnapshot.Table stores = new SchemaSnapshot.Table(null, "stores", List.of(new SchemaSnapshot.Column("id", "int"),
                new SchemaSnapshot.Column("name", "text")), List.of("id"), List.of());
        SchemaSnapshot changed = new SchemaSnapshot(true, List.of(SampleSchema.CUSTOMERS, SampleSchema.ORDERS, stores),
                List.of(new SchemaSnapshot.ForeignKey(SampleSchema.ORDERS, "customer_id", SampleSchema.CUSTOMERS, "id")));
        DetectionMerge.Result again = DetectionMerge.merge(decided,
                new SuggestionBuilder("shop", null, 10).build(changed), "shop");
        assertEquals(1, again.newTypes());
        assertTrue(again.model().type("store").isPresent());
        assertTrue(again.model().type("product").isEmpty(), "an open suggestion no longer in the source goes");
        assertTrue(again.model().type("review").orElseThrow().provenance().signals().contains(DetectionMerge.MISSING));
    }

    @Test
    void elementsOfAnotherDataSourceStayUntouched() {
        OntologyModel first = DetectionMerge.merge(OntologyModel.empty(), detected(), "shop").model();
        DetectionMerge.Result other = DetectionMerge.merge(first,
                new SuggestionBuilder("archive", null, 10).build(new SchemaSnapshot(true, List.of(SampleSchema.CUSTOMERS), List.of())),
                "archive");
        assertTrue(other.model().type("customer").isPresent());
        assertTrue(other.model().type("customer_2").isPresent(), "the same table elsewhere gets its own key");
        assertEquals(first.objectTypes().size() + 1, other.model().objectTypes().size());
    }
}
