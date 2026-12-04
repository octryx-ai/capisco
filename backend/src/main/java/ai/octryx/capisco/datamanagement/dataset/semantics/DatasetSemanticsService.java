package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.service.DatabaseMetadataService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.privacy.PiiClassifications;
import ai.octryx.capisco.privacy.SqlLineage;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Reads and maintains the chart semantics of a dataset (ADMIN only - no tenant-scoped role
 * maintains them).
 */
@Service
public class DatasetSemanticsService {
    private final DatasetRepository datasets;
    private PiiClassifications classifications;
    private DatabaseMetadataService metadata;

    public DatasetSemanticsService(DatasetRepository datasets) {
        this.datasets = datasets;
    }

    /** Optional so that plain unit tests can build the service; in the application both are always there. */
    @Autowired(required = false)
    void setCollaborators(PiiClassifications classifications, DatabaseMetadataService metadata) {
        this.classifications = classifications;
        this.metadata = metadata;
    }

    @Transactional(readOnly = true)
    public DatasetSemantics semantics(Long datasetId) {
        Dataset d = load(datasetId);
        return build(d, decided(d));
    }

    private List<SqlLineage.Classified> decided(Dataset d) {
        List<Long> sources = d.getAllDataSources().stream().map(DataSource::getId).toList();
        return classifications == null ? List.of() : classifications.of(sources);
    }

    /** The semantics of a loaded dataset under these privacy decisions - pure, so tests can hold it. */
    public static DatasetSemantics build(Dataset d, List<SqlLineage.Classified> decided) {
        return SemanticsBuilder.build(d, decided);
    }

    static String relation(Dataset d) {
        return SemanticsBuilder.relation(d);
    }

    /** The grammar text of a stored metric: CUSTOM holds it, the simple types are agg(source column). */
    static String definition(DatasetMetric m) {
        return SemanticsBuilder.definition(m);
    }

    // ------------------------------------------------------------------ maintain (ADMIN)

    public record FieldUpdate(String name, String label, String type, Boolean personal, String format, Boolean active) {
    }

    public record MetricUpdate(String name, String label, String expression, String format, String description) {
    }

    public record Update(String defaultTimeColumn, List<FieldUpdate> fields, List<MetricUpdate> metrics) {
    }

    /**
     * Applies field and metric changes by name (metrics are added or changed, never removed).
     * Refuses the whole update when any field, type, format, time field or metric does not hold.
     */
    @Transactional
    public DatasetSemantics update(Long datasetId, Update update) {
        Dataset d = load(datasetId);
        Map<String, DatasetColumn> byName = new HashMap<>();
        d.getColumns().forEach(c -> byName.put(c.getName(), c));
        for (FieldUpdate f : update.fields() == null ? List.<FieldUpdate>of() : update.fields()) {
            DatasetColumn c = byName.get(f.name());
            if (c == null) {
                throw new IllegalArgumentException("Unknown field '" + f.name() + "' - discover it first.");
            }
            if (f.label() != null) {
                c.setDisplayName(f.label().isBlank() ? null : f.label().strip());
            }
            if (f.type() != null) {
                FieldType t = FieldType.parse(f.type());
                c.setSemanticType(t == null ? null : t.wire());
            }
            if (f.personal() != null) {
                c.setPersonal(f.personal() ? Boolean.TRUE : null);
            }
            if (f.format() != null) {
                c.setFormat(format(f.format()));
            }
            if (f.active() != null) {
                c.setActive(f.active());
            }
        }
        if (update.defaultTimeColumn() != null) {
            d.setDefaultTimeColumn(update.defaultTimeColumn().isBlank() ? null : update.defaultTimeColumn().strip());
        }
        Map<String, DatasetMetric> metrics = new HashMap<>();
        d.getMetrics().forEach(m -> metrics.put(m.getName(), m));
        for (MetricUpdate m : update.metrics() == null ? List.<MetricUpdate>of() : update.metrics()) {
            if (m.name() == null || !DatasetSemantics.IDENTIFIER.matcher(m.name()).matches()) {
                throw new IllegalArgumentException("A metric name must be a plain name (letters, digits, _): " + m.name());
            }
            DatasetMetric stored = metrics.get(m.name());
            if (stored == null) {
                stored = new DatasetMetric();
                stored.setName(m.name());
                d.addMetric(stored);
                metrics.put(m.name(), stored);
            }
            if (m.expression() != null) {
                stored.setType(DatasetMetric.MetricType.CUSTOM);
                stored.setExpression(m.expression().strip());
                stored.setSourceColumn("*"); // required by the entity; the expression is what counts
            }
            if (m.label() != null) {
                stored.setDisplayName(m.label().isBlank() ? null : m.label().strip());
            }
            if (m.format() != null) {
                stored.setFormat(format(m.format()));
            }
            if (m.description() != null) {
                stored.setDescription(m.description().isBlank() ? null : m.description().strip());
            }
            if (stored.getType() == null) {
                throw new IllegalArgumentException("The new metric '" + m.name() + "' needs an expression.");
            }
        }
        DatasetSemantics result = build(d, decided(d));
        if (d.getDefaultTimeColumn() != null && result.defaultTimeColumn() == null) {
            throw new IllegalArgumentException("The default time field '" + d.getDefaultTimeColumn() + "' is no active time field.");
        }
        for (MetricUpdate m : update.metrics() == null ? List.<MetricUpdate>of() : update.metrics()) {
            DatasetSemantics.Metric checked = result.metrics().get(m.name());
            if (checked != null && !checked.usable()) {
                throw new IllegalArgumentException("Metric '" + m.name() + "': " + checked.error());
            }
        }
        datasets.save(d);
        return semantics(datasetId);
    }

    // ------------------------------------------------------------------ check one metric before saving (ADMIN)

    /** The answer of a dry check of one metric (the builder's "Create metric" form). */
    public record MetricCheck(boolean valid, Map<String, String> problems, List<String> fields, List<String> metrics,
                              List<String> personal, List<Map<String, String>> breaks, DatasetSemantics candidate) {
    }

    @Transactional(readOnly = true)
    public MetricCheck checkMetric(Long datasetId, MetricUpdate metric) {
        Dataset d = load(datasetId);
        return checkMetric(d, decided(d), metric);
    }

    /** Checks a metric exactly as {@link #update} would, without changing the dataset. */
    public static MetricCheck checkMetric(Dataset d, List<SqlLineage.Classified> decided, MetricUpdate m) {
        return MetricChecker.checkMetric(d, decided, m);
    }

    /**
     * Every column of the dataset as the setup panel lists it - also the inactive ones, which charts do not see: name,
     * label, database type, whether the field type was set by hand ({@code typeSet}), format, active.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> columns(Long datasetId) {
        Dataset d = load(datasetId);
        List<DatasetColumn> columns = new ArrayList<>(d.getColumns());
        columns.sort(Comparator.comparing((DatasetColumn c) -> c.getDisplayOrder() == null ? Integer.MAX_VALUE : c.getDisplayOrder())
                .thenComparing(DatasetColumn::getName, Comparator.nullsLast(Comparator.naturalOrder())));
        List<Map<String, Object>> out = new ArrayList<>();
        for (DatasetColumn c : columns) {
            if (c.getName() == null) {
                continue;
            }
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("name", c.getName());
            v.put("label", c.getDisplayName());
            v.put("dataType", c.getDataType());
            v.put("type", (c.getSemanticType() != null && !c.getSemanticType().isBlank()
                    ? FieldType.parse(c.getSemanticType()) : FieldType.infer(c.getDataType())).wire());
            v.put("typeSet", c.getSemanticType() != null && !c.getSemanticType().isBlank());
            v.put("format", c.getFormat());
            v.put("active", c.isActive());
            v.put("usable", DatasetSemantics.IDENTIFIER.matcher(c.getName()).matches() && !c.getName().startsWith("__"));
            out.add(v);
        }
        return out;
    }

    @Transactional
    public void deleteMetric(Long datasetId, String name) {
        Dataset d = load(datasetId);
        DatasetMetric m = d.getMetrics().stream().filter(x -> x.getName().equals(name)).findFirst()
                .orElseThrow(() -> new EntityNotFoundException("Metric " + name + " not found"));
        d.removeMetric(m);
        datasets.save(d);
    }

    /**
     * Adds the columns the database reports and the dataset does not list yet (active, type from the database);
     * returns the names added. Existing columns stay as they are.
     */
    @Transactional
    public List<String> discover(Long datasetId) {
        Dataset d = load(datasetId);
        String relation = relation(d);
        if (relation == null || d.getDataSource() == null || metadata == null) {
            throw new IllegalArgumentException("The dataset names no table or query to read the fields from.");
        }
        List<Map<String, Object>> found = metadata.getQueryColumns(d.getDataSource().getId(), "SELECT * FROM " + relation
                + " AS __src", null);
        Map<String, DatasetColumn> known = new HashMap<>();
        d.getColumns().forEach(c -> known.put(c.getName().toLowerCase(Locale.ROOT), c));
        List<String> added = new ArrayList<>();
        int order = d.getColumns().size();
        for (Map<String, Object> col : found) {
            String name = String.valueOf(col.get("label") != null ? col.get("label") : col.get("name"));
            if (name.isBlank() || known.containsKey(name.toLowerCase(Locale.ROOT))) {
                continue;
            }
            DatasetColumn c = new DatasetColumn();
            c.setName(name);
            Object typeName = col.get("typeName") != null ? col.get("typeName") : col.get("dataType");
            c.setDataType(typeName == null ? null : String.valueOf(typeName));
            c.setActive(true);
            c.setDisplayOrder(order++);
            d.addColumn(c);
            known.put(name.toLowerCase(Locale.ROOT), c);
            added.add(name);
        }
        datasets.save(d);
        return added;
    }

    private static String format(String format) {
        if (format.isBlank()) {
            return null;
        }
        if (!DatasetSemantics.FORMAT.matcher(format.strip()).matches()) {
            throw new IllegalArgumentException("A format is a short hint like integer, decimal:2, percent, currency:EUR.");
        }
        return format.strip();
    }

    private Dataset load(Long id) {
        return datasets.findById(id).orElseThrow(() -> new EntityNotFoundException("Dataset " + id + " not found"));
    }
}
