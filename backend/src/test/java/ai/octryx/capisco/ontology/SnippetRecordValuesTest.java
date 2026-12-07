package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.runtime.SnippetRecordValues;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;

class SnippetRecordValuesTest {

    @Test
    @DisplayName("Record values are read outside the snippet's read-only transaction (reading an object logs its query)")
    void readsOutsideTheCallersTransaction() throws NoSuchMethodException {
        Transactional tx = SnippetRecordValues.class.getMethod("of", Long.class, String.class, String.class)
                .getAnnotation(Transactional.class);
        assertEquals(Propagation.NOT_SUPPORTED, tx.propagation());
    }
}
