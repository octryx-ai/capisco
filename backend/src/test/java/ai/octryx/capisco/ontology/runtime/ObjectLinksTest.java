package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyFixtures;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.LinkTarget;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ObjectLinksTest {

    private static VisibleOntology visible(Set<Long> readable) {
        return OntologyRuntime.filter("ops", OntologyFixtures.shop(),
                key -> Optional.ofNullable(OntologyFixtures.DATASETS.get(key)), readable::contains);
    }

    @Test
    void keyColumnsReferencesAndEventColumnsLinkToTheirObjects() {
        VisibleOntology all = visible(Set.of(1L, 2L, 3L, 4L, 5L, 6L));
        assertEquals(Map.of("id", new LinkTarget("order", null), "customer_id", new LinkTarget("customer", null)),
                ObjectLinks.forDataset(all, 2L));
        assertEquals(Map.of("order_id", new LinkTarget("order", null)), ObjectLinks.forDataset(all, 3L));
    }

    @Test
    void aColumnPointingAtAnInvisibleTypeDoesNotLink() {
        assertEquals(Map.of("id", new LinkTarget("order", null)),
                ObjectLinks.forDataset(visible(Set.of(2L, 3L)), 2L));
    }
}
