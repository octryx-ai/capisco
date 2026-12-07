package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.conversation.snippet.RecordValues;
import ai.octryx.capisco.ontology.OntologyOwners;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Snippet placeholders {@code record.<field>}: the record fields of the conversation's object, read as the writer. It
 * reads outside the caller's read-only transaction, like the fields API: reading the object logs its query.
 */
@Component
public class SnippetRecordValues implements RecordValues {

    private static final Logger log = LoggerFactory.getLogger(SnippetRecordValues.class);

    private final ObjectFields fields;
    private final OntologyOwners owners;

    public SnippetRecordValues(ObjectFields fields, OntologyOwners owners) {
        this.fields = fields;
        this.owners = owners;
    }

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Map<String, String> of(Long workspaceId, String type, String key) {
        try {
            Map<String, String> out = new LinkedHashMap<>();
            fields.values(owners.scopeOf(workspaceId).key(), type, key).forEach((k, v) -> out.put(k, v == null ? "" : String.valueOf(v)));
            return out;
        } catch (RuntimeException unavailable) {
            log.debug("No record fields for {} {}: {}", type, key, unavailable.getMessage());
            return Map.of();
        }
    }
}
