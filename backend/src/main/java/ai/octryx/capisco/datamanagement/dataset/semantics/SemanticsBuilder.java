package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.privacy.MaskType;
import ai.octryx.capisco.privacy.PiiSuggestions;
import ai.octryx.capisco.privacy.SqlLineage;

import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Builds the chart semantics of a loaded dataset under the privacy decisions; pure, without storage. */
final class SemanticsBuilder {
    private SemanticsBuilder() {
    }

    /**
     * The semantics of a loaded dataset under these privacy decisions - pure, so tests can hold it.
     * Personal data is decided in ONE place, the data management's privacy decisions
     * (pii_field_classifications, {@code /api/privacy/fields}).
     */
    static DatasetSemantics build(Dataset d, List<SqlLineage.Classified> decided) {
        String relation = relation(d);
        SqlLineage.Result lineage = relation == null ? SqlLineage.Result.none()
                : SqlLineage.analyse("SELECT * FROM " + relation + " AS __src", decided);
        Map<String, java.util.Optional<MaskType>> decisions = decisions(lineage, decided);
        Map<String, DatasetSemantics.Field> fields = new LinkedHashMap<>();
        List<DatasetColumn> columns = new ArrayList<>(d.getColumns());
        columns.sort(Comparator.comparing((DatasetColumn c) -> c.getDisplayOrder() == null ? Integer.MAX_VALUE : c.getDisplayOrder())
                .thenComparing(DatasetColumn::getName, Comparator.nullsLast(Comparator.naturalOrder())));
        for (DatasetColumn c : columns) {
            if (!c.isActive() || c.getName() == null || !DatasetSemantics.IDENTIFIER.matcher(c.getName()).matches()
                    || c.getName().startsWith("__")) {
                continue; // inactive, a name that would need quoting, or one of the compiler's __ names
            }
            MaskType byLineage = lineage.typeOf(c.getName());
            java.util.Optional<MaskType> own = decisions.get(SqlLineage.normal(c.getName()));
            String decision = byLineage != null ? byLineage.name() : own != null ? own.map(Enum::name).orElse("NONE") : null;
            PiiSuggestions.Rule proposal = decision == null ? PiiSuggestions.suggest(c.getName()) : null;
            boolean byDataset = Boolean.TRUE.equals(c.getPersonal());
            String source = byLineage != null ? "privacy" : byDataset ? "dataset" : proposal != null ? "suggested" : null;
            FieldType type = c.getSemanticType() != null && !c.getSemanticType().isBlank()
                    ? FieldType.parse(c.getSemanticType()) : FieldType.infer(c.getDataType());
            fields.put(c.getName(), new DatasetSemantics.Field(c.getName(),
                    c.getDisplayName() != null && !c.getDisplayName().isBlank() ? c.getDisplayName() : c.getName(),
                    type, source != null, source, c.getFormat(), c.getDataType(), decision,
                    proposal == null ? null : proposal.type().name()));
        }
        Map<String, DatasetSemantics.Metric> metrics = metrics(d.getMetrics(), fields);
        List<DataSource> all = d.getAllDataSources();
        String driver = all.size() == 1 ? all.get(0).getDriverClass() : null;
        String time = d.getDefaultTimeColumn();
        if (time != null && (fields.get(time) == null || fields.get(time).type() != FieldType.TIME)) {
            time = null;
        }
        return new DatasetSemantics(d.getId(), d.getName(), relation, d.getType() == Dataset.DatasetType.VIRTUAL
                && d.getQuery() != null && !d.getQuery().isBlank(), driver,
                all.stream().map(DataSource::getId).toList(), time, java.util.Collections.unmodifiableMap(fields), metrics);
    }

    /** The decisions on the columns of the tables the dataset reads, by column name (empty = not personal). */
    private static Map<String, java.util.Optional<MaskType>> decisions(SqlLineage.Result lineage,
                                                                      List<SqlLineage.Classified> decided) {
        Map<String, java.util.Optional<MaskType>> out = new HashMap<>();
        for (SqlLineage.Classified c : decided) {
            String table = SqlLineage.normal(c.table());
            if (lineage.tables().stream().anyMatch(t -> SqlLineage.tableMatches(table, t))) {
                // two decisions on one name: the personal one wins
                out.merge(SqlLineage.normal(c.column()), java.util.Optional.ofNullable(c.type()),
                        (a, b) -> a.isPresent() ? a : b);
            }
        }
        return out;
    }

    /**
     * The FROM item: the table written bare (the tenant filter recognises a bare name), or the dataset's query in
     * parentheses. Null when the dataset has neither in a usable form.
     */
    static String relation(Dataset d) {
        if (d.getType() == Dataset.DatasetType.VIRTUAL && d.getQuery() != null && !d.getQuery().isBlank()) {
            String q = d.getQuery().strip().replaceAll("[;\\s]+$", "");
            String head = q.toLowerCase(Locale.ROOT);
            return head.startsWith("select") || head.startsWith("with") ? "(\n" + q + "\n)" : null;
        }
        String t = d.getTableName();
        return t != null && DatasetSemantics.TABLE.matcher(t.trim()).matches() ? t.trim() : null;
    }

    /** Parses every metric, then resolves and checks each against the fields; failures keep their reason. */
    static Map<String, DatasetSemantics.Metric> metrics(List<DatasetMetric> stored, Map<String, DatasetSemantics.Field> fields) {
        Map<String, MetricExpression.Node> parsed = new HashMap<>();
        Map<String, String> errors = new HashMap<>();
        Map<String, String> sources = new LinkedHashMap<>();
        List<DatasetMetric> ordered = new ArrayList<>(stored);
        ordered.sort(Comparator.comparing((DatasetMetric m) -> m.getDisplayOrder() == null ? Integer.MAX_VALUE : m.getDisplayOrder())
                .thenComparing(DatasetMetric::getName, Comparator.nullsLast(Comparator.naturalOrder())));
        for (DatasetMetric m : ordered) {
            if (m.getName() == null || !DatasetSemantics.IDENTIFIER.matcher(m.getName()).matches()) {
                continue;
            }
            String source = definition(m);
            sources.put(m.getName(), source);
            if (fields.containsKey(m.getName())) {
                errors.put(m.getName(), "A metric may not be named like a field.");
                continue;
            }
            try {
                parsed.put(m.getName(), MetricExpression.parse(source));
            } catch (IllegalArgumentException e) {
                errors.put(m.getName(), e.getMessage());
            }
        }
        Map<String, DatasetSemantics.Metric> out = new LinkedHashMap<>();
        for (DatasetMetric m : ordered) {
            String name = m.getName();
            if (!sources.containsKey(name)) {
                continue;
            }
            MetricExpression.Node node = null;
            String error = errors.get(name);
            if (error == null) {
                try {
                    node = MetricExpression.check(MetricExpression.resolve(parsed.get(name), parsed::get), fields::get,
                            ZoneOffset.UTC);
                } catch (IllegalArgumentException e) {
                    error = e.getMessage();
                }
            }
            String format = m.getFormat() != null && DatasetSemantics.FORMAT.matcher(m.getFormat()).matches() ? m.getFormat() : null;
            out.put(name, new DatasetSemantics.Metric(name, m.getDisplayName() != null && !m.getDisplayName().isBlank()
                    ? m.getDisplayName() : name, format, m.getDescription(), sources.get(name), node, error));
        }
        return java.util.Collections.unmodifiableMap(out);
    }

    /** The grammar text of a stored metric: CUSTOM holds it, the simple types are agg(source column). */
    static String definition(DatasetMetric m) {
        if (m.getType() == null || m.getType() == DatasetMetric.MetricType.CUSTOM) {
            return m.getExpression();
        }
        String column = m.getSourceColumn() == null || m.getSourceColumn().isBlank() ? "*" : m.getSourceColumn().trim();
        String agg = switch (m.getType()) {
            case SUM -> "sum";
            case COUNT -> "count";
            case AVG -> "avg";
            case MIN -> "min";
            case MAX -> "max";
            case DISTINCT_COUNT -> "count_distinct";
            case CUSTOM -> throw new IllegalStateException();
        };
        return agg + "(" + column + ")";
    }
}
