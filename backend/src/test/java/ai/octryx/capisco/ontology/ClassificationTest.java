package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Values name concepts by code, preferred label or synonym; the review lists what maps and what does not. */
class ClassificationTest {

    private static final Taxonomy CATEGORIES = new Taxonomy("category", "Categories", null, List.of(
            new Concept("10", "Home", List.of("House"), null, null),
            new Concept("11", "Lamps", List.of("Lighting", "Lights"), null, "10"),
            new Concept("Home", "Code that looks like a label", List.of(), null, null)), null, SuggestionStatus.ACCEPTED, null);

    @Test
    void aValueNamesAConceptByCodeLabelOrSynonymIgnoringCaseAndSpaces() {
        assertEquals("11", CATEGORIES.conceptFor(11).orElseThrow().code(), "a number finds its code");
        assertEquals("11", CATEGORIES.conceptFor(" lamps ").orElseThrow().code());
        assertEquals("11", CATEGORIES.conceptFor("LIGHTING").orElseThrow().code());
        assertEquals("10", CATEGORIES.conceptFor("house").orElseThrow().code());
        assertEquals("Home", CATEGORIES.conceptFor("home").orElseThrow().code(), "a code wins over another concept's label");
        assertTrue(CATEGORIES.conceptFor("garden").isEmpty());
        assertTrue(CATEGORIES.conceptFor(null).isEmpty());
    }

    @Test
    void theReviewSplitsMappedAndUnmappedValuesWithTheirCounts() {
        ClassificationReview.Review review = ClassificationReview.classify(CATEGORIES, "category", List.of(
                Map.of("facet_value", "11", "facet_count", 4L), Map.of("facet_value", "Lights", "facet_count", 2L),
                Map.of("facet_value", "Garden", "facet_count", 7L), Map.of("facet_value", "Patio", "facet_count", 1L)));
        assertEquals(List.of("11:code", "Lights:synonym"), review.mapped().stream().map(v -> v.value() + ":" + v.via()).toList());
        assertEquals("Lamps", review.mapped().get(1).conceptLabel());
        assertEquals(List.of("Garden", "Patio"), review.unmapped().stream().map(ClassificationReview.Value::value).toList(),
                "unmapped values come most frequent first");
    }

    @Test
    void anObjectCarriesItsConceptAndEveryBroaderConcept() {
        assertEquals(List.of("10", "11"), CATEGORIES.path("11").stream().map(Concept::code).toList());
        assertEquals(java.util.Set.of("10", "11"), CATEGORIES.subtree("10"));
        Taxonomy cyclic = CATEGORIES.withConcepts(List.of(new Concept("a", "A", List.of(), null, "b"),
                new Concept("b", "B", List.of(), null, "a")));
        assertEquals(2, cyclic.path("a").size(), "a stored cycle ends instead of looping");
    }
}
