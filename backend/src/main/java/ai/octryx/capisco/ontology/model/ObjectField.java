package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * A field stored by Capisco for the objects of a type; its {@code key} never changes and a field no longer wanted is
 * retired, so its values stay. A {@code CHOICE} names a taxonomy, an {@code OBJECT} field the type it points at.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ObjectField(String key, String label, FieldKind kind, String taxonomy, String targetType,
                          Boolean required, FieldAudience readers, FieldAudience editors, Boolean retired, String help) {

    public ObjectField {
        if (required == null) required = false;
        if (retired == null) retired = false;
        if (kind == null) kind = FieldKind.TEXT;
        if (readers == null) readers = FieldAudience.MEMBERS;
        if (editors == null) editors = FieldAudience.MEMBERS;
        if (taxonomy != null && taxonomy.isBlank()) taxonomy = null;
        if (targetType != null && targetType.isBlank()) targetType = null;
    }

    public ObjectField retire() {
        return new ObjectField(key, label, kind, taxonomy, targetType, false, readers, editors, true, help);
    }
}
