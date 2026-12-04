package ai.octryx.capisco.assistant;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;
import java.util.*;

/** Explicit per-dataset projection and reference keys. Empty policy means no data access. */
@Component
public class AssistantDataPolicy {
    public record Rule(
            String dataset,
            List<String> keyColumns,
            List<String> fields,
            String sourceTable,
            Map<String, String> keyTypes,
            String dataAsOf,
            List<String> allowedModels,
            String sourceMode,
            boolean allFields,
            String sourceQuery) {}

    private static final List<String> USER_MODELS = List.of("default", "reasoning", "local");
    private final Map<String, Rule> rules = new LinkedHashMap<>();

    public AssistantDataPolicy(AssistantSettings settings) {
        JsonNode json = AssistantJson.read(settings.dataPolicy());
        if (!json.isObject() || json.size() > 20)
            throw new IllegalArgumentException("Invalid assistant data policy");
        json.fields()
                .forEachRemaining(
                        e -> {
                            List<String> keys = names(e.getValue().path("keyColumns")),
                                    fields =
                                            names(
                                                    e.getValue().path("fields").isMissingNode()
                                                            ? AssistantJson.read("[]")
                                                            : e.getValue().path("fields"));
                            String sourceQuery = e.getValue().path("sourceQuery").asText("");
                            if (sourceQuery.length() > 65536)
                                throw new IllegalArgumentException(
                                        "Invalid assistant source query");
                            String sourceMode =
                                    e.getValue()
                                            .path("sourceMode")
                                            .asText(sourceQuery.isBlank() ? "TABLE" : "PAGE_QUERY");
                            boolean allFields = e.getValue().path("allFields").asBoolean(false);
                            if (!Set.of("TABLE", "PAGE_QUERY").contains(sourceMode)
                                    || (allFields || !sourceQuery.isBlank())
                                            && !"PAGE_QUERY".equals(sourceMode))
                                throw new IllegalArgumentException("Invalid assistant source mode");
                            if (keys.isEmpty()
                                    || keys.size() > 3
                                    || fields.size() > 256
                                    || !allFields
                                            && (fields.isEmpty() || !fields.containsAll(keys)))
                                throw new IllegalArgumentException("Invalid assistant data policy");
                            String relation = e.getValue().path("sourceTable").asText("");
                            if (!relation.isBlank()
                                    && !relation.matches(
                                            "[A-Za-z_][A-Za-z0-9_]*(\\.[A-Za-z_][A-Za-z0-9_]*){0,2}"))
                                throw new IllegalArgumentException(
                                        "Invalid assistant source relation");
                            var types = new LinkedHashMap<String, String>();
                            JsonNode configured = e.getValue().path("keyTypes");
                            if (!configured.isMissingNode() && !configured.isObject())
                                throw new IllegalArgumentException("Invalid assistant key types");
                            configured
                                    .fields()
                                    .forEachRemaining(
                                            t -> {
                                                if (!keys.contains(t.getKey())
                                                        || !Set.of(
                                                                        "STRING",
                                                                        "LONG",
                                                                        "UUID",
                                                                        "DATE",
                                                                        "TIMESTAMP",
                                                                        "TIMESTAMP_WITH_TIME_ZONE")
                                                                .contains(t.getValue().asText()))
                                                    throw new IllegalArgumentException(
                                                            "Invalid assistant key type");
                                                types.put(t.getKey(), t.getValue().asText());
                                            });
                            var models = new TreeSet<String>();
                            JsonNode allowed = e.getValue().path("allowedModels");
                            if (allowed.isMissingNode()) models.addAll(USER_MODELS);
                            else {
                                if (!allowed.isArray() || allowed.size() > 4)
                                    throw new IllegalArgumentException(
                                            "Invalid assistant data models");
                                allowed.forEach(
                                        m -> {
                                            if (!m.isTextual())
                                                throw new IllegalArgumentException(
                                                        "Invalid assistant data model");
                                            AssistantModelCatalog.model(m.asText());
                                            models.add(m.asText());
                                        });
                            }
                            rules.put(
                                    e.getKey(),
                                    new Rule(
                                            e.getKey(),
                                            keys,
                                            fields,
                                            relation,
                                            Map.copyOf(types),
                                            e.getValue()
                                                    .path("dataAsOf")
                                                    .asText("Source watermark unknown"),
                                            List.copyOf(models),
                                            sourceMode,
                                            allFields,
                                            sourceQuery));
                        });
    }

    private static List<String> names(JsonNode values) {
        if (!values.isArray()) throw new IllegalArgumentException("Invalid assistant data policy");
        List<String> out = new ArrayList<>();
        for (var v : values) {
            String s = v.asText();
            if (!s.matches("[A-Za-z_][A-Za-z0-9_]*"))
                throw new IllegalArgumentException("Invalid assistant field");
            out.add(s);
        }
        return List.copyOf(out);
    }

    public Collection<Rule> rules() {
        return List.copyOf(rules.values());
    }

    public String scopeToken() {
        var canonical = new TreeMap<String, Object>();
        rules.forEach(
                (name, rule) ->
                        canonical.put(
                                name,
                                List.of(
                                        rule.keyColumns(),
                                        rule.fields(),
                                        rule.sourceTable(),
                                        new TreeMap<>(rule.keyTypes()),
                                        rule.dataAsOf(),
                                        rule.allowedModels(),
                                        rule.sourceMode(),
                                        rule.allFields(),
                                        rule.sourceQuery())));
        return AssistantJson.write(canonical);
    }

    public Rule require(String name, String model) {
        var rule = require(name);
        if (model == null || !rule.allowedModels().contains(model))
            throw new org.springframework.security.access.AccessDeniedException(
                    "assistant.dataModelDenied");
        return rule;
    }

    public Rule require(String name) {
        var r = rules.get(name);
        if (r == null)
            throw new org.springframework.security.access.AccessDeniedException(
                    "assistant.datasetBlocked");
        return r;
    }
}
