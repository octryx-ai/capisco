package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/**
 * A kind of business object on top of a dataset (by its name), found by detection on {@code table} of
 * {@code dataSourceName}; {@code page} names a custom object page. An abstract type has no dataset of its own: its objects
 * are those of the types that extend it. {@code fields} are stored by Capisco and saved through {@code fieldsWorkflow}.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ObjectType(String key, String name, String plural, String icon, String datasetKey,
                         String dataSourceName, String table, String keyColumn, String titleColumn, String page,
                         List<ObjectProperty> properties, SuggestionStatus status, Provenance provenance,
                         boolean abstractType, List<ObjectAction> actions, List<ObjectField> fields,
                         String fieldsWorkflow) {

    public ObjectType {
        properties = properties == null ? List.of() : List.copyOf(properties);
        actions = actions == null ? List.of() : List.copyOf(actions);
        fields = fields == null ? List.of() : List.copyOf(fields);
        if (fieldsWorkflow != null && fieldsWorkflow.isBlank()) fieldsWorkflow = null;
        if (status == null) status = SuggestionStatus.SUGGESTED;
    }

    public ObjectType(String key, String name, String plural, String icon, String datasetKey, String dataSourceName,
                      String table, String keyColumn, String titleColumn, String page, List<ObjectProperty> properties,
                      SuggestionStatus status, Provenance provenance, boolean abstractType, List<ObjectAction> actions) {
        this(key, name, plural, icon, datasetKey, dataSourceName, table, keyColumn, titleColumn, page, properties,
                status, provenance, abstractType, actions, List.of(), null);
    }

    public ObjectType(String key, String name, String plural, String icon, String datasetKey, String dataSourceName,
                      String table, String keyColumn, String titleColumn, String page, List<ObjectProperty> properties,
                      SuggestionStatus status, Provenance provenance) {
        this(key, name, plural, icon, datasetKey, dataSourceName, table, keyColumn, titleColumn, page, properties,
                status, provenance, false, List.of());
    }

    public ObjectType withDecision(SuggestionStatus decided, Provenance decidedProvenance) {
        return new ObjectType(key, name, plural, icon, datasetKey, dataSourceName, table, keyColumn, titleColumn,
                page, properties, decided, decidedProvenance, abstractType, actions, fields, fieldsWorkflow);
    }

    public ObjectType withDataset(String dataset) {
        return new ObjectType(key, name, plural, icon, dataset, dataSourceName, table, keyColumn, titleColumn,
                page, properties, status, provenance, abstractType, actions, fields, fieldsWorkflow);
    }

    public ObjectType withKey(String next) {
        return new ObjectType(next, name, plural, icon, datasetKey, dataSourceName, table, keyColumn, titleColumn,
                page, properties, status, provenance, abstractType, actions, fields, fieldsWorkflow);
    }

    public ObjectType withProperties(List<ObjectProperty> next) {
        return new ObjectType(key, name, plural, icon, datasetKey, dataSourceName, table, keyColumn, titleColumn,
                page, next, status, provenance, abstractType, actions, fields, fieldsWorkflow);
    }

    public ObjectType withFields(List<ObjectField> next, String workflow) {
        return new ObjectType(key, name, plural, icon, datasetKey, dataSourceName, table, keyColumn, titleColumn,
                page, properties, status, provenance, abstractType, actions, next, workflow);
    }

    public ObjectType withProvenance(Provenance next) {
        return withDecision(status, next);
    }

    public boolean hasColumn(String column) {
        return column != null && properties.stream().anyMatch(p -> p.column().equalsIgnoreCase(column));
    }

    /** True when the title is only the key: the runtime then names the object after what it points at. */
    public boolean titledByKey() {
        return titleColumn == null || titleColumn.equalsIgnoreCase(keyColumn);
    }
}
