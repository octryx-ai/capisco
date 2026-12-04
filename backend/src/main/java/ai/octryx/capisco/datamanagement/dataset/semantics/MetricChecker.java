package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService.MetricCheck;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService.MetricUpdate;
import ai.octryx.capisco.privacy.SqlLineage;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The dry check of one metric, on transient copies so nothing of the dataset changes. */
final class MetricChecker {
    private MetricChecker() {
    }

    /**
     * Checks a metric exactly as {@link DatasetSemanticsService#update} would - name, format,
     * expression parsed, resolved and held against the fields - on transient copies, so nothing of
     * the dataset changes.
     */
    static MetricCheck checkMetric(Dataset d, List<SqlLineage.Classified> decided, MetricUpdate m) {
        DatasetSemantics current = SemanticsBuilder.build(d, decided);
        Map<String, String> problems = new LinkedHashMap<>();
        String name = m.name() == null ? "" : m.name().strip();
        boolean nameOk = false;
        if (name.isEmpty()) {
            problems.put("name", "Give the metric a name.");
        } else if (!DatasetSemantics.IDENTIFIER.matcher(name).matches() || name.startsWith("__")) {
            problems.put("name", "A metric name is a plain name: letters, digits and _, starting with a letter.");
        } else if (d.getColumns().stream().anyMatch(c -> name.equalsIgnoreCase(c.getName()))) {
            problems.put("name", "A metric may not be named like a field.");
        } else {
            nameOk = true;
        }
        if (m.format() != null && !m.format().isBlank() && !DatasetSemantics.FORMAT.matcher(m.format().strip()).matches()) {
            problems.put("format", "A format is a short hint like integer, decimal:2, percent, currency:EUR.");
        }
        // the candidate under its own name, or under a stand-in while the name is not usable yet
        String key = nameOk ? name : "__candidate";
        List<DatasetMetric> copies = new ArrayList<>();
        for (DatasetMetric stored : d.getMetrics()) {
            if (stored.getName() != null && !stored.getName().equals(key)) {
                copies.add(copy(stored));
            }
        }
        DatasetMetric candidate = new DatasetMetric();
        candidate.setName(key);
        candidate.setType(DatasetMetric.MetricType.CUSTOM);
        candidate.setExpression(m.expression() == null ? null : m.expression().strip());
        candidate.setSourceColumn("*");
        candidate.setDisplayName(m.label());
        candidate.setFormat(problems.containsKey("format") || m.format() == null || m.format().isBlank() ? null : m.format().strip());
        candidate.setDescription(m.description());
        d.getMetrics().stream().filter(x -> key.equals(x.getName())).findFirst()
                .ifPresent(x -> candidate.setDisplayOrder(x.getDisplayOrder()));
        copies.add(candidate);
        Map<String, DatasetSemantics.Metric> metrics = SemanticsBuilder.metrics(copies, current.fields());
        DatasetSemantics.Metric checked = metrics.get(key);

        List<String> fields = new ArrayList<>();
        List<String> named = new ArrayList<>();
        if (checked != null && checked.usable()) {
            java.util.Set<String> seen = new java.util.LinkedHashSet<>();
            MetricExpression.fields(checked.expression(), seen::add);
            fields.addAll(seen);
        } else {
            problems.put("expression", checked == null ? "The metric has no expression." : checked.error());
        }
        try {
            refs(MetricExpression.parse(candidate.getExpression()), named);
        } catch (IllegalArgumentException e) {
            // already reported as the expression's problem
        }
        List<String> personal = fields.stream().filter(f -> current.field(f) != null && current.field(f).personal()).toList();
        List<Map<String, String>> breaks = new ArrayList<>();
        if (nameOk) {
            current.metrics().values().forEach(before -> {
                DatasetSemantics.Metric after = metrics.get(before.name());
                if (!before.name().equals(key) && before.usable() && after != null && !after.usable()) {
                    breaks.add(Map.of("name", before.name(), "error", String.valueOf(after.error())));
                }
            });
        }
        DatasetSemantics withCandidate = new DatasetSemantics(current.datasetId(), current.name(), current.relation(),
                current.query(), current.driverClass(), current.dataSourceIds(), current.defaultTimeColumn(), current.fields(),
                metrics);
        return new MetricCheck(problems.isEmpty(), java.util.Collections.unmodifiableMap(problems), List.copyOf(fields),
                List.copyOf(named), personal, List.copyOf(breaks), withCandidate);
    }

    private static DatasetMetric copy(DatasetMetric m) {
        DatasetMetric c = new DatasetMetric();
        c.setName(m.getName());
        c.setType(m.getType());
        c.setExpression(m.getExpression());
        c.setSourceColumn(m.getSourceColumn());
        c.setDisplayName(m.getDisplayName());
        c.setFormat(m.getFormat());
        c.setDescription(m.getDescription());
        c.setDisplayOrder(m.getDisplayOrder());
        return c;
    }

    /** The metric names an expression names directly, in order, once each. */
    private static void refs(MetricExpression.Node node, List<String> out) {
        switch (node) {
            case MetricExpression.Ref r -> {
                if (!out.contains(r.metric())) out.add(r.metric());
            }
            case MetricExpression.Bin b -> {
                refs(b.left(), out);
                refs(b.right(), out);
            }
            case MetricExpression.Neg n -> refs(n.inner(), out);
            default -> { }
        }
    }
}
