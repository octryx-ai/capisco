package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Rows of a dataset that happen to an object at a time: {@code objectColumn} of the event dataset matches
 * {@code targetColumn} of the object type, {@code timeColumn} orders the timeline.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record TimeEvent(String key, String name, String datasetKey, String dataSourceName, String table,
                        String timeColumn, String objectType, String objectColumn, String targetColumn,
                        String titleColumn, SuggestionStatus status, Provenance provenance) {

    public TimeEvent {
        if (status == null) status = SuggestionStatus.SUGGESTED;
    }

    public TimeEvent withDecision(SuggestionStatus decided, Provenance decidedProvenance) {
        return new TimeEvent(key, name, datasetKey, dataSourceName, table, timeColumn, objectType, objectColumn,
                targetColumn, titleColumn, decided, decidedProvenance);
    }

    public TimeEvent withDataset(String dataset) {
        return new TimeEvent(key, name, dataset, dataSourceName, table, timeColumn, objectType, objectColumn,
                targetColumn, titleColumn, status, provenance);
    }

    public TimeEvent withKey(String next) {
        return new TimeEvent(next, name, datasetKey, dataSourceName, table, timeColumn, objectType, objectColumn,
                targetColumn, titleColumn, status, provenance);
    }

    public TimeEvent withOwner(String type) {
        return new TimeEvent(key, name, datasetKey, dataSourceName, table, timeColumn, type, objectColumn,
                targetColumn, titleColumn, status, provenance);
    }

    public TimeEvent withProvenance(Provenance next) {
        return withDecision(status, next);
    }
}
