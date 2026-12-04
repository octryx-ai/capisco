package ai.octryx.capisco.listmanager.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** What a lookup in one reference list found: the entries whose lookup columns hold the given values. */
public record ListLookupResult(String listName, String resultLabel, String description, boolean found,
                               List<FoundEntry> entries, Map<String, Object> summary, LocalDateTime lookedUpAt) {

    /** Nothing found in the named list. */
    public static ListLookupResult none(String listName, String resultLabel, String description) {
        return new ListLookupResult(listName, resultLabel, description, false, List.of(), Map.of(), LocalDateTime.now());
    }

    /** One entry: the values that matched, all its values, the enrichment columns it hands back, and the share matched. */
    public record FoundEntry(Long entryId, Map<String, String> matchedValues, Map<String, String> entryValues,
                             Map<String, String> enrichment, double score) {
    }
}
