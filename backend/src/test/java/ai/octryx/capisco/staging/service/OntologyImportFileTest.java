package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.ontology.OntologyJson;
import ai.octryx.capisco.ontology.OntologyTestDb;
import ai.octryx.capisco.ontology.OntologyVersion;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A pack installer ships a hand-written ontology/&lt;workspace&gt;.json in its staging ZIP: elements without a status are
 * accepted, left-out names are derived, and what the editor would refuse to publish comes back as a hint.
 */
class OntologyImportFileTest {

    private static final String MINIMAL = """
        {"workspace": "ops", "ownerWorkspace": "ops", "model": {
          "objectTypes": [
            {"key": "customer", "datasetKey": "customers", "keyColumn": "id", "titleColumn": "name",
             "properties": [{"column": "name"}, {"column": "country", "kind": "COUNTRY", "taxonomy": "region"}]},
            {"key": "order", "datasetKey": "orders", "keyColumn": "id", "titleColumn": "order_number",
             "properties": [{"column": "total", "kind": "AMOUNT"}]}],
          "relations": [{"sourceType": "order", "targetType": "customer", "sourceColumn": "customer_id"}],
          "timeEvents": [{"key": "order_events", "datasetKey": "order_events", "timeColumn": "occurred_at",
                          "objectType": "order", "objectColumn": "order_id", "titleColumn": "event_type"}],
          "taxonomies": [{"key": "region", "concepts": [{"code": "EU", "label": "Europe"}, {"code": "NL", "parent": "EU"}]}]
        }}""";

    private OntologyTestDb target;
    private StagingOntology importer;

    @BeforeEach
    void setUp() {
        target = new OntologyTestDb();
        target.db.workspace("ops");
        OwnershipTestDb.signIn("root", "ADMIN");
        importer = new StagingOntology(target.versions.repository(), target.owners, target.datasets, target.db.jdbc);
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void aMinimalHandWrittenFileIsPublishedWithEverythingAccepted() throws Exception {
        List<String> hints = new ArrayList<>();
        assertEquals("created", importer.apply(ExportKinds.MAPPER.readTree(MINIMAL), hints, null));
        assertEquals(List.of(), hints);
        OntologyVersion saved = target.versions.rows.get(0);
        assertEquals(OntologyVersion.State.PUBLISHED, saved.getState());

        OntologyModel accepted = OntologyJson.read(saved.getModel()).accepted();
        assertEquals(2, accepted.objectTypes().size());
        ObjectType customer = accepted.type("customer").orElseThrow();
        assertEquals("Customer", customer.name());
        assertEquals("Customers", customer.plural());
        assertTrue(customer.properties().stream().allMatch(ObjectProperty::visible));
        assertEquals("Country", customer.properties().get(1).label());

        RelationType placed = accepted.relation("order_customer").orElseThrow();
        assertEquals("id", placed.targetColumn(), "the target type's key column");
        assertEquals("Customer", placed.forwardName());
        assertEquals("Orders", placed.backwardName());
        assertEquals("id", accepted.timeEvents().get(0).targetColumn());
        assertEquals("NL", accepted.taxonomy("region").orElseThrow().concept("NL").orElseThrow().label());
        assertEquals("unchanged", importer.apply(ExportKinds.MAPPER.readTree(MINIMAL), new ArrayList<>(), null));
    }

    @Test
    void whatTheEditorWouldRefuseComesBackAsAHint() throws Exception {
        String typo = MINIMAL.replace("\"order_number\"", "\"order_no\"").replace("\"region\", \"concepts\"", "\"regions\", \"concepts\"");
        List<String> hints = new ArrayList<>();
        importer.apply(ExportKinds.MAPPER.readTree(typo), hints, null);
        assertTrue(hints.contains("ontology/ops.json: Object type 'order': title column 'order_no' is not a column of dataset 'orders'"),
                hints.toString());
        assertTrue(hints.stream().anyMatch(h -> h.contains("bound to taxonomy 'region', which is not accepted")), hints.toString());
    }
}
