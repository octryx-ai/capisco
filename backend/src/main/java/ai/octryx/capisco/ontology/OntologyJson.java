package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.OntologyModel;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;

/** Reads and writes the stored model; unknown fields are ignored so older and newer versions stay readable. */
public final class OntologyJson {

    private static final ObjectMapper MAPPER = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
            .configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true);

    private OntologyJson() {
    }

    public static OntologyModel read(String json) {
        if (json == null || json.isBlank()) return OntologyModel.empty();
        try {
            return MAPPER.readValue(json, OntologyModel.class);
        } catch (Exception e) {
            throw new IllegalStateException("The stored ontology cannot be read: " + e.getMessage(), e);
        }
    }

    public static String write(OntologyModel model) {
        try {
            return MAPPER.writeValueAsString(model == null ? OntologyModel.empty() : model);
        } catch (Exception e) {
            throw new IllegalStateException("The ontology cannot be written: " + e.getMessage(), e);
        }
    }

    public static ObjectMapper mapper() {
        return MAPPER;
    }
}
