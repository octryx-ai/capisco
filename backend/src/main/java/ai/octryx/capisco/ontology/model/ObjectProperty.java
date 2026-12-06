package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * One dataset column shown on the object page; {@code visible} decides whether the page shows it. A property bound
 * to a taxonomy ({@code taxonomy}) classifies its objects: its values name concepts by code, label or synonym.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ObjectProperty(String column, String label, PropertyKind kind, boolean visible, String dataType,
                             String taxonomy) {

    public ObjectProperty {
        if (kind == null) kind = PropertyKind.TEXT;
        if (taxonomy != null && taxonomy.isBlank()) taxonomy = null;
    }

    public ObjectProperty(String column, String label, PropertyKind kind, boolean visible, String dataType) {
        this(column, label, kind, visible, dataType, null);
    }
}
