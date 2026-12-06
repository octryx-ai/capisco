package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class OntologyValidationTest {

    @Test
    void theShopOntologyIsPublishable() {
        assertEquals(List.of(), OntologyValidation.problems(OntologyFixtures.shop(),
                key -> Optional.ofNullable(OntologyFixtures.DATASETS.get(key))));
    }

    @Test
    void missingDatasetsColumnsAndUnacceptedEndsAreReported() {
        OntologyModel shop = OntologyFixtures.shop();
        List<ObjectType> types = List.of(
                OntologyFixtures.type("customer", "customers", "nickname", "name"),
                OntologyFixtures.type("order", "orders", "order_number").withDecision(SuggestionStatus.REJECTED, null),
                OntologyFixtures.type("product", "gone", "title"));
        List<String> problems = OntologyValidation.problems(new OntologyModel(types, shop.relations(), shop.timeEvents()),
                key -> Optional.ofNullable(OntologyFixtures.DATASETS.get(key)));
        assertTrue(problems.contains("Object type 'customer': title column 'nickname' is not a column of dataset 'customers'"), problems.toString());
        assertTrue(problems.contains("Object type 'product': dataset 'gone' not found"), problems.toString());
        assertTrue(problems.contains("Relation 'order_customer': both object types have to be accepted"), problems.toString());
        assertTrue(problems.contains("Time event 'order_events': object type 'order' is not accepted"), problems.toString());
    }

    @Test
    void aColumnThatIsNoPlainIdentifierNeverReachesTheRuntime() {
        OntologyModel shop = OntologyFixtures.shop();
        ObjectType bad = new ObjectType("customer", "Customer", "Customers", "Box", "customers", "shop", "customers",
                "id", "name\" FROM x --", null, List.of(), SuggestionStatus.ACCEPTED, null);
        List<String> problems = OntologyValidation.problems(new OntologyModel(List.of(bad), List.of(), List.of()),
                key -> Optional.of(new OntologyDatasets.DatasetRef(1L, "customers", "customers", null, java.util.Map.of())));
        assertTrue(problems.stream().anyMatch(p -> p.contains("is not a plain column name")), problems.toString());
    }
}
