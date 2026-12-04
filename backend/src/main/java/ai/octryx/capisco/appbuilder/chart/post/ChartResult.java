package ai.octryx.capisco.appbuilder.chart.post;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Map;

/**
 * The answer of a chart query: flat rows like every page query, and a column list that
 * says what each column is - the x axis, a group, a metric, a comparison, the band, a share.
 */
public record ChartResult(List<Column> columns, List<Map<String, Object>> rows, int rowCount, boolean truncated,
                          long executionTimeMs, Range range,
                          @JsonInclude(JsonInclude.Include.NON_NULL) CrossFilter crossFilter) {

    /** @param role x, group, metric, compare, bandLow, bandHigh, share */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Column(String name, String role, String type, String grain, String label, String format,
                         String metric, String offset, String output) {
    }

    /**
     * Which page cross-filters narrowed the answer (only when the spec takes them, {@code crossFilter: true}):
     * {@code applied} fields, {@code ignored} = sent but not a field of this dataset.
     */
    public record CrossFilter(List<String> applied, List<String> ignored) {
    }

    /** The resolved time range, local in {@code timeZone}. */
    public record Range(String from, String to, String timeZone) {
    }
}
