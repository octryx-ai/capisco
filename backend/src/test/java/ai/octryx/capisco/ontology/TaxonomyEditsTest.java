package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Taxonomies are made, changed and removed in the draft, versioned with the ontology and compared between versions. */
class TaxonomyEditsTest {

    private OntologyTestDb test;
    private OntologyVersionService versions;

    @BeforeEach
    void setUp() {
        test = new OntologyTestDb();
        test.db.workspace("ops");
        OwnershipTestDb.signIn("root", "ADMIN");
        versions = test.service();
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private static Taxonomy edited(String key, String name, Concept... concepts) {
        return new Taxonomy(key, name, null, List.of(concepts), null, null, null);
    }

    private static OntologyModel with(OntologyModel base, Taxonomy... taxonomies) {
        return base.withTaxonomies(List.of(taxonomies));
    }

    @Test
    void aTaxonomyIsCreatedChangedAndRemovedByHand() {
        OntologyScope ops = test.scope("ops");
        versions.saveDraft(ops, OntologyFixtures.shop());
        OntologyModel created = OntologyJson.read(versions.editDraft(ops, with(OntologyFixtures.shop(), edited(null, "Risk types",
                new Concept("high", "High", List.of(), null, null),
                new Concept("high-ops", "Operational", List.of(" Ops ", "", "Ops"), null, "high")))).getModel());
        Taxonomy risk = created.taxonomy("risk_types").orElseThrow();
        assertEquals(SuggestionStatus.ACCEPTED, risk.status(), "hand-made is accepted");
        assertEquals(List.of("manual"), risk.provenance().signals());
        assertEquals(List.of("Ops"), risk.concept("high-ops").orElseThrow().altLabels(), "synonyms are trimmed and unique");

        OntologyModel renamed = OntologyJson.read(versions.editDraft(ops, with(OntologyFixtures.shop(), edited("risk_types", "Risks",
                new Concept("high", "Severe", List.of(), null, null),
                new Concept("high-ops", "Operational", List.of(), null, "high"),
                new Concept("low", "Low", List.of(), null, "nowhere")))).getModel());
        Taxonomy risks = renamed.taxonomy("risk_types").orElseThrow();
        assertEquals("Risks", risks.name());
        assertEquals("Severe", risks.concept("high").orElseThrow().label());
        assertNull(risks.concept("low").orElseThrow().parent(), "an unknown parent makes a root");

        OntologyModel removed = OntologyJson.read(versions.editDraft(ops, OntologyFixtures.shop()).getModel());
        assertTrue(removed.taxonomies().isEmpty());
    }

    @Test
    void conceptCyclesAndDuplicateCodesAreCleaned() {
        List<Concept> cleaned = OntologyTaxonomyEdits.concepts(List.of(
                new Concept("a", "A", List.of(), null, "b"), new Concept("b", "B", List.of(), null, "a"),
                new Concept("a", "Again", List.of(), null, null), new Concept(" ", "Blank", List.of(), null, null)));
        assertEquals(List.of("a", "b"), cleaned.stream().map(Concept::code).toList());
        assertTrue(cleaned.stream().anyMatch(c -> c.parent() == null), "the cycle is broken");
    }

    @Test
    void aDetectedTaxonomyStaysUntilRejectedAndKeepsItsOrigin() {
        OntologyScope ops = test.scope("ops");
        TaxonomySource source = new TaxonomySource(TaxonomySource.Kind.LOOKUP, "shop", "categories", "id", "name", null);
        Taxonomy detected = new Taxonomy("category", "Categories", null, List.of(new Concept("1", "Home", List.of(), null, null)),
                source, SuggestionStatus.SUGGESTED, new Provenance(List.of("lookup-table"), 0.7, null, null, null));
        versions.saveDraft(ops, with(OntologyFixtures.shop(), detected));
        OntologyModel afterEdit = OntologyJson.read(versions.editDraft(ops, OntologyFixtures.shop()).getModel());
        assertEquals(1, afterEdit.taxonomies().size(), "omitting a detected taxonomy does not delete it");
        Taxonomy forged = new Taxonomy("category", "Categories", null, detected.concepts(), null, SuggestionStatus.ACCEPTED,
                Provenance.manual("mallory", "t9"));
        Taxonomy kept = OntologyJson.read(versions.editDraft(ops, with(OntologyFixtures.shop(), forged)).getModel())
                .taxonomy("category").orElseThrow();
        assertEquals(SuggestionStatus.SUGGESTED, kept.status(), "status comes from the stored draft");
        assertEquals(source, kept.source());
        OntologyModel decided = OntologyJson.read(versions.decide(ops, "taxonomy", List.of("category"), SuggestionStatus.REJECTED).getModel());
        assertEquals(SuggestionStatus.REJECTED, decided.taxonomy("category").orElseThrow().status());
        assertEquals("root", decided.taxonomy("category").orElseThrow().provenance().confirmedBy());
    }

    @Test
    void taxonomiesAreVersionedWithTheOntologyAndShowInTheDiff() {
        OntologyScope ops = test.scope("ops");
        Taxonomy first = new Taxonomy("category", "Categories", null, List.of(new Concept("1", "Home", List.of(), null, null)),
                null, SuggestionStatus.ACCEPTED, Provenance.manual("root", "t0"));
        versions.saveDraft(ops, with(OntologyFixtures.shop(), first));
        assertEquals(1, versions.publish(ops).getVersionNumber());
        versions.saveDraft(test.scope("ops"), with(OntologyFixtures.shop(), first.withConcepts(List.of(
                new Concept("1", "Home", List.of("House"), null, null), new Concept("2", "Garden", List.of(), null, null)))));
        versions.publish(test.scope("ops"));

        List<OntologyVersion> all = versions.versions(test.scope("ops"));
        OntologyModel v1 = OntologyJson.read(all.get(1).getModel());
        OntologyModel v2 = OntologyJson.read(all.get(0).getModel());
        assertEquals(1, v1.taxonomy("category").orElseThrow().concepts().size(), "the archived version keeps its concepts");
        assertEquals(2, v2.taxonomy("category").orElseThrow().concepts().size());
        List<OntologyDiff.Change> diff = OntologyDiff.between(v1, v2);
        assertEquals(1, diff.size());
        assertEquals("taxonomy", diff.get(0).kind());
        assertEquals("changed", diff.get(0).change());
        assertEquals(List.of("concepts"), diff.get(0).fields());
    }

    @Test
    void anUnacceptedTaxonomyBehindABoundPropertyStopsThePublish() {
        OntologyScope ops = test.scope("ops");
        OntologyModel shop = OntologyFixtures.shop();
        List<ObjectType> types = shop.objectTypes().stream().map(t -> !t.key().equals("product") ? t
                : t.withProperties(List.of(new ObjectProperty("title", "Title", PropertyKind.TEXT, true, null, "category")))).toList();
        versions.saveDraft(ops, shop.withTypes(types));
        OntologyValidationException refused = assertThrows(OntologyValidationException.class, () -> versions.publish(test.scope("ops")));
        assertTrue(refused.problems().get(0).contains("bound to taxonomy 'category', which is not accepted"), refused.problems().toString());
    }
}
