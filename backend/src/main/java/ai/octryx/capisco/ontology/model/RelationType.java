package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * A relation between two object types: {@code sourceColumn} of the source type matches {@code targetColumn} of the
 * target type. Many-to-many goes through a link dataset whose two columns point at those columns.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record RelationType(String key, String sourceType, String targetType, String sourceColumn,
                           String targetColumn, Cardinality cardinality, String linkDatasetKey, String linkTable,
                           String linkSourceColumn, String linkTargetColumn, String forwardName,
                           String backwardName, SuggestionStatus status, Provenance provenance) {

    public RelationType {
        if (cardinality == null) cardinality = Cardinality.MANY_TO_ONE;
        if (status == null) status = SuggestionStatus.SUGGESTED;
    }

    public RelationType withDecision(SuggestionStatus decided, Provenance decidedProvenance) {
        return new RelationType(key, sourceType, targetType, sourceColumn, targetColumn, cardinality,
                linkDatasetKey, linkTable, linkSourceColumn, linkTargetColumn, forwardName, backwardName,
                decided, decidedProvenance);
    }

    public RelationType withLinkDataset(String dataset) {
        return new RelationType(key, sourceType, targetType, sourceColumn, targetColumn, cardinality, dataset,
                linkTable, linkSourceColumn, linkTargetColumn, forwardName, backwardName, status, provenance);
    }

    public RelationType withProvenance(Provenance next) {
        return withDecision(status, next);
    }

    public boolean manyToMany() {
        return cardinality == Cardinality.MANY_TO_MANY;
    }
}
