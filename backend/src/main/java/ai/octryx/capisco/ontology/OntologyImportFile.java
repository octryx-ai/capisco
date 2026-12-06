package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.OntologyModel;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.HashMap;
import java.util.Map;

/**
 * Reads the model of an ontology file (ontology/&lt;workspace&gt;.json, see docs/ontology-file.md), also when written by
 * hand: an element without a status counts as accepted, and names, labels and keys left out are derived.
 */
public final class OntologyImportFile {

    private OntologyImportFile() {
    }

    public static OntologyModel read(JsonNode model) {
        if (model == null || !model.isObject()) return OntologyModel.empty();
        ObjectNode copy = model.deepCopy();
        Map<String, String> typeNames = new HashMap<>();
        Map<String, String> typeKeys = new HashMap<>();
        for (JsonNode node : copy.path("objectTypes")) {
            if (!(node instanceof ObjectNode type)) continue;
            accepted(type);
            String key = type.path("key").asText("");
            fill(type, "name", OntologyNames.label(key));
            fill(type, "plural", OntologyNames.label(OntologyNames.plural(key)));
            for (JsonNode p : type.path("properties")) {
                if (!(p instanceof ObjectNode property)) continue;
                fill(property, "label", OntologyNames.label(property.path("column").asText("")));
                if (!property.has("visible")) property.put("visible", true);
            }
            typeNames.put(key, type.path("name").asText());
            typeKeys.put(key, type.path("keyColumn").asText(null));
        }
        for (JsonNode node : copy.path("relations")) {
            if (!(node instanceof ObjectNode relation)) continue;
            accepted(relation);
            String source = relation.path("sourceType").asText("");
            String target = relation.path("targetType").asText("");
            fill(relation, "key", source + "_" + target);
            fill(relation, "targetColumn", typeKeys.get(target));
            fill(relation, "forwardName", typeNames.getOrDefault(target, OntologyNames.label(target)));
            fill(relation, "backwardName", OntologyNames.label(OntologyNames.plural(source)));
        }
        for (JsonNode node : copy.path("timeEvents")) {
            if (!(node instanceof ObjectNode event)) continue;
            accepted(event);
            fill(event, "name", OntologyNames.label(event.path("key").asText("")));
            fill(event, "targetColumn", typeKeys.get(event.path("objectType").asText("")));
        }
        for (JsonNode node : copy.path("taxonomies")) {
            if (!(node instanceof ObjectNode taxonomy)) continue;
            accepted(taxonomy);
            fill(taxonomy, "name", OntologyNames.label(taxonomy.path("key").asText("")));
            for (JsonNode c : taxonomy.path("concepts")) {
                if (c instanceof ObjectNode concept) fill(concept, "label", concept.path("code").asText(null));
            }
        }
        for (JsonNode node : copy.path("specializations")) {
            if (!(node instanceof ObjectNode link)) continue;
            accepted(link);
            fill(link, "key", link.path("subType").asText("") + "_is_" + link.path("superType").asText(""));
        }
        try {
            return OntologyJson.mapper().treeToValue(copy, OntologyModel.class);
        } catch (Exception e) {
            throw new IllegalArgumentException("The ontology file cannot be read: " + e.getMessage(), e);
        }
    }

    private static void accepted(ObjectNode element) {
        fill(element, "status", "ACCEPTED");
    }

    private static void fill(ObjectNode element, String field, String value) {
        JsonNode present = element.get(field);
        if ((present == null || present.isNull() || present.asText().isBlank()) && value != null) element.put(field, value);
    }
}
