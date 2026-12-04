package ai.octryx.capisco.moduleapi.connector;

import java.util.List;
import java.util.Map;

/**
 * What a READ operation returns.
 *
 * @param rows        one map per row, keys = declared column names
 * @param hasMore     true when the answer was cut at the call's limit
 * @param description what was read, for the page author (never data, never a secret)
 */
public record ConnectorRows(List<Map<String, Object>> rows, boolean hasMore, String description) {}
