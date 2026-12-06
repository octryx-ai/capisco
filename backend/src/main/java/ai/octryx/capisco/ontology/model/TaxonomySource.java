package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Where detection found a taxonomy: a self-referencing table ({@code TREE}), a lookup table with code and label
 * ({@code LOOKUP}) or the distinct values of a text column ({@code VALUES}).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record TaxonomySource(Kind kind, String dataSourceName, String table, String codeColumn, String labelColumn,
                             String parentColumn) {

    public enum Kind { TREE, LOOKUP, VALUES }
}
