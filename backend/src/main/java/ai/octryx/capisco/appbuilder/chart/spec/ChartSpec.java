package ai.octryx.capisco.appbuilder.chart.spec;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.List;

/**
 * Declarative chart query (field names and choices, never SQL), checked against the dataset by ChartPlanner. Unknown
 * keys are refused; {@code crossFilter} lets page cross-filters narrow the chart.
 */
public record ChartSpec(Integer version, List<MetricSpec> metrics, Axis x, List<String> groupBy, SeriesLimit seriesLimit,
                        List<FilterSpec> filters, TimeSpec time, String timeZone, List<SortSpec> sort, Integer rowLimit,
                        Analysis analysis, Drill drill, Boolean crossFilter) {

    /** A dataset metric ({@code metric}) or an aggregate over a field ({@code aggregate} + {@code column}). */
    public record MetricSpec(String id, String metric, String column, String aggregate, String label, String format) {
    }

    /** Time axis (with grain) or category axis (without). */
    public record Axis(String column, String grain) {
    }

    /** @param rest "other" or "drop" */
    public record SeriesLimit(Integer count, String metric, String rest, String otherLabel) {
    }

    /** {@code value} for one value, {@code values} for in / not in / between; {@code param} names a page value. */
    public record FilterSpec(String column, String op, Object value, List<Object> values, String param, Boolean required) {
    }

    public record TimeSpec(String column, String range, String param) {
    }

    public record SortSpec(String by, Boolean desc) {
    }

    public record Analysis(Comparison comparison, Rolling rolling, Contribution contribution, String fill, Band band) {
    }

    public record Comparison(List<String> offsets, String output) {
    }

    public record Rolling(String type, Integer window) {
    }

    public record Contribution(String orientation) {
    }

    public record Band(Integer weeks, String stat, List<Double> quantiles) {
    }

    public record Drill(List<String> columns, Integer limit) {
    }

    private static final ObjectMapper STRICT = new ObjectMapper()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
            .enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES);

    /** Reads a spec; a missing spec, a wrong shape or an unknown key is an IllegalArgumentException. */
    public static ChartSpec read(JsonNode node) {
        if (node == null || !node.isObject()) {
            throw new IllegalArgumentException("The chart description is missing.");
        }
        try {
            return STRICT.treeToValue(node, ChartSpec.class);
        } catch (com.fasterxml.jackson.core.JsonProcessingException | IllegalArgumentException e) {
            String why = e instanceof com.fasterxml.jackson.core.JsonProcessingException j ? j.getOriginalMessage() : e.getMessage();
            throw new IllegalArgumentException("The chart description cannot be read: " + firstLine(why));
        }
    }

    private static String firstLine(String text) {
        if (text == null) {
            return "";
        }
        int nl = text.indexOf('\n');
        String line = nl < 0 ? text : text.substring(0, nl);
        return line.length() > 200 ? line.substring(0, 200) : line;
    }
}
