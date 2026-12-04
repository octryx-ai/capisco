package ai.octryx.capisco.datamanagement.dataset.semantics;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * A dataset as a chart sees it: where its rows come from, its fields with their meaning and
 * privacy, and its saved metrics.
 */
public record DatasetSemantics(Long datasetId, String name, String relation, boolean query, String driverClass,
                               List<Long> dataSourceIds, String defaultTimeColumn, Map<String, Field> fields,
                               Map<String, Metric> metrics) {

    /** A plain identifier - the only shape a field name may have to be used in a chart. */
    public static final Pattern IDENTIFIER = Pattern.compile("[A-Za-z_][A-Za-z0-9_]{0,99}");
    /** A table name, optionally with schema / catalog, written bare (the tenant filter reads it that way). */
    public static final Pattern TABLE = Pattern.compile("[A-Za-z_][A-Za-z0-9_]*(\\.[A-Za-z_][A-Za-z0-9_]*){0,2}");
    public static final Pattern FORMAT = Pattern.compile("[A-Za-z0-9:._%-]{1,32}");

    /**
     * @param personal       only counted in a chart: classified personal by the privacy decisions,
     * marked on the dataset, or undecided while its name looks like personal data @param
     * personalSource "privacy", "dataset", "suggested" or null
     */
    public record Field(String name, String label, FieldType type, boolean personal, String personalSource,
                        String format, String dataType, String decision, String suggestion) {
    }

    /** @param expression null when {@code error} says why the metric cannot be used */
    public record Metric(String name, String label, String format, String description, String source,
                         MetricExpression.Node expression, String error) {
        public boolean usable() {
            return expression != null;
        }
    }

    public Field field(String name) {
        return name == null ? null : fields.get(name);
    }

    /** The field, or an exception naming it - unknown names are refused, never guessed. */
    public static Field require(Function<String, Field> fields, String name) {
        Field f = name == null ? null : fields.apply(name);
        if (f == null) {
            throw new IllegalArgumentException("Unknown field '" + name + "'.");
        }
        return f;
    }

    public Field require(String name) {
        return require(this::field, name);
    }
}
