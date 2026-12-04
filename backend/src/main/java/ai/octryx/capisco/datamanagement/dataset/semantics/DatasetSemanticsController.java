package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.appbuilder.chart.ChartMetricUsage;
import ai.octryx.capisco.appbuilder.chart.ChartQueryService;
import ai.octryx.capisco.privacy.SqlLineage;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Chart semantics of a dataset - field meaning and saved metrics. ADMIN only: no tenant-scoped role
 * maintains metrics or field metadata.
 */
@RestController
@RequestMapping("/api/datasets/{id}/semantics")
@PreAuthorize("hasRole('ADMIN')")
public class DatasetSemanticsController {

    private final DatasetSemanticsService service;
    private ChartQueryService charts;
    private ChartMetricUsage usage;

    public DatasetSemanticsController(DatasetSemanticsService service) {
        this.service = service;
    }

    /** Optional so that plain unit tests can build the controller; without it a metric check has no sample value. */
    @Autowired(required = false)
    void setCharts(ChartQueryService charts) {
        this.charts = charts;
    }

    /** Optional like the chart service: without it the usage answer is empty (and says so). */
    @Autowired(required = false)
    void setUsage(ChartMetricUsage usage) {
        this.usage = usage;
    }

    /** The semantics, plus (additions only) every column incl. the inactive ones for the setup panel. */
    @GetMapping
    public ResponseEntity<?> read(@PathVariable Long id) {
        return answer(() -> withColumns(id, view(service.semantics(id))));
    }

    @PutMapping
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody DatasetSemanticsService.Update update) {
        return answer(() -> withColumns(id, view(service.update(id, update))));
    }

    private Map<String, Object> withColumns(Long id, Map<String, Object> view) {
        view.put("columns", service.columns(id));
        return view;
    }

    /**
     * The body of a dry metric check: the metric as the form holds it; {@code sample} asks for one value of it over
     * {@code range} (default "last 7 days" on the default time field; the whole dataset when it has none).
     */
    public record MetricCheckRequest(String name, String label, String expression, String format, String description,
                                     Boolean sample, String range, String timeZone) {
    }

    /**
     * Checks a metric before it is saved (the builder's "Create metric" form): the same parse,
     * resolve and field check as the save, on copies - nothing is written.
     */
    @PostMapping("/metrics/validate")
    public ResponseEntity<?> validateMetric(@PathVariable Long id, @RequestBody MetricCheckRequest body) {
        return answer(() -> {
            DatasetSemanticsService.MetricCheck check = service.checkMetric(id, new DatasetSemanticsService.MetricUpdate(
                    body.name(), body.label(), body.expression(), body.format(), body.description()));
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("valid", check.valid());
            out.put("problems", check.problems());
            out.put("fields", check.fields());
            out.put("metrics", check.metrics());
            out.put("personal", check.personal());
            out.put("breaks", check.breaks());
            Object sample = null;
            String sampleError = null;
            if (check.valid() && Boolean.TRUE.equals(body.sample())) {
                if (charts == null) {
                    sampleError = "No sample value here.";
                } else {
                    try {
                        sample = charts.sampleMetric(check.candidate(), body.name().strip(), body.range(), body.timeZone());
                    } catch (RuntimeException e) {
                        sampleError = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
                    }
                }
            }
            out.put("sample", sample);
            out.put("sampleError", sampleError);
            return out;
        });
    }

    /**
     * Adds the columns the database reports, and answers with the privacy review of all fields right away - so a new
     * field is seen with its decision (or as undecided, with the catalogue's proposal) the moment it exists.
     */
    @PostMapping("/discover")
    public ResponseEntity<?> discover(@PathVariable Long id) {
        return answer(() -> {
            List<String> added = service.discover(id);
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("added", added);
            out.put("privacy", privacy(service.semantics(id)));
            return out;
        });
    }

    /** The fields held against the privacy decisions of the data management (the one place they are kept). */
    @GetMapping("/privacy")
    public ResponseEntity<?> privacy(@PathVariable Long id) {
        return answer(() -> privacy(service.semantics(id)));
    }

    /**
     * personal: decided personal (mask type); notPersonal: decided not personal; undecided: nobody
     * decided - with the catalogue's proposal where the name looks personal (such a field is only
     * counted in charts until decided); markedOnDataset: personal only by the dataset's own mark.
     */
    static Map<String, Object> privacy(DatasetSemantics s) {
        List<Map<String, Object>> personal = new ArrayList<>();
        List<String> notPersonal = new ArrayList<>();
        List<Map<String, Object>> undecided = new ArrayList<>();
        List<String> marked = new ArrayList<>();
        for (DatasetSemantics.Field f : s.fields().values()) {
            if (f.decision() == null) {
                Map<String, Object> u = new LinkedHashMap<>();
                u.put("name", f.name());
                u.put("suggestion", f.suggestion());
                undecided.add(u);
            } else if (f.decision().equals("NONE")) {
                notPersonal.add(f.name());
            } else {
                personal.add(Map.of("name", f.name(), "maskType", f.decision()));
            }
            if ("dataset".equals(f.personalSource())) {
                marked.add(f.name());
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dataSourceIds", s.dataSourceIds());
        out.put("personal", personal);
        out.put("notPersonal", notPersonal);
        out.put("undecided", undecided);
        out.put("markedOnDataset", marked);
        out.put("decideAt", "/api/privacy/fields");
        // The tables the dataset reads - where its decisions are taken on the privacy page
        out.put("tables", s.relation() == null ? List.of()
                : List.copyOf(SqlLineage.analyse("SELECT * FROM " + s.relation() + " AS __src", List.of()).tables()));
        return out;
    }

    /**
     * Where a metric is used before it is deleted: the chart queries of published pages that name
     * it on this dataset ({@code pageId}, {@code pageName}, {@code slug}, {@code query}). 404 for
     * an unknown dataset or metric.
     */
    @GetMapping("/metrics/{name}/usage")
    public ResponseEntity<?> metricUsage(@PathVariable Long id, @PathVariable String name) {
        return answer(() -> {
            DatasetSemantics s = service.semantics(id);
            if (!s.metrics().containsKey(name)) {
                throw new EntityNotFoundException("Metric " + name + " not found");
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("datasetId", id);
            out.put("metric", name);
            out.put("scanned", usage != null);
            out.put("usages", usage == null ? List.of() : usage.usages(id, name));
            return out;
        });
    }

    @DeleteMapping("/metrics/{name}")
    public ResponseEntity<?> deleteMetric(@PathVariable Long id, @PathVariable String name) {
        return answer(() -> {
            service.deleteMetric(id, name);
            return Map.of("deleted", name);
        });
    }

    /** The semantics as the admin page shows them: every field and every metric, with the error of a broken one. */
    public static Map<String, Object> view(DatasetSemantics s) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("datasetId", s.datasetId());
        out.put("name", s.name());
        out.put("defaultTimeColumn", s.defaultTimeColumn());
        out.put("chartable", s.relation() != null && s.driverClass() != null);
        List<Map<String, Object>> fields = new ArrayList<>();
        s.fields().values().forEach(f -> fields.add(field(f)));
        out.put("fields", fields);
        List<Map<String, Object>> metrics = new ArrayList<>();
        s.metrics().values().forEach(m -> {
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("name", m.name());
            v.put("label", m.label());
            v.put("expression", m.source());
            v.put("format", m.format());
            v.put("description", m.description());
            v.put("valid", m.usable());
            v.put("error", m.error());
            metrics.add(v);
        });
        out.put("metrics", metrics);
        return out;
    }

    static Map<String, Object> field(DatasetSemantics.Field f) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("name", f.name());
        v.put("label", f.label());
        v.put("type", f.type().wire());
        v.put("personal", f.personal());
        v.put("personalSource", f.personalSource());
        v.put("decision", f.decision());
        v.put("suggestion", f.suggestion());
        v.put("format", f.format());
        v.put("dataType", f.dataType());
        return v;
    }

    private static ResponseEntity<?> answer(java.util.function.Supplier<Object> call) {
        try {
            return ResponseEntity.ok(call.get());
        } catch (EntityNotFoundException e) {
            return ResponseEntity.status(404).body(Map.of("error", String.valueOf(e.getMessage())));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(e.getMessage())));
        }
    }
}
