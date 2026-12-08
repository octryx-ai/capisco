package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryShape;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * The telemetry shape of a dataset: which shape its rows have and which column plays each role. ADMIN only, like the
 * rest of a dataset's semantics. The suggestion recognises the OpenTelemetry tables by their columns.
 */
@RestController
@RequestMapping("/api/datasets/{id}/telemetry")
@PreAuthorize("hasRole('ADMIN')")
public class TelemetrySettingsController {

    private final DatasetRepository datasets;

    public TelemetrySettingsController(DatasetRepository datasets) {
        this.datasets = datasets;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Map<String, Object> read(@PathVariable Long id) {
        Dataset d = dataset(id);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("settings", TelemetrySettings.fromJson(d.getTelemetry()).map(TelemetrySettings::toMap).orElse(null));
        out.put("suggestion", suggest(columns(d)).map(TelemetrySettings::toMap).orElse(null));
        out.put("columns", columns(d));
        out.put("roles", roles());
        return out;
    }

    @PutMapping
    @Transactional
    public ResponseEntity<?> save(@PathVariable Long id, @RequestBody(required = false) Map<String, Object> body) {
        Dataset d = dataset(id);
        if (body == null || body.get("shape") == null || String.valueOf(body.get("shape")).isBlank()) {
            d.setTelemetry(null);
            datasets.save(d);
            return ResponseEntity.ok(Map.of("settings", Map.of()));
        }
        try {
            TelemetrySettings s = TelemetrySettings.fromMap(body);
            List<String> known = columns(d);
            for (String column : s.columns().values()) {
                if (!known.isEmpty() && known.stream().noneMatch(c -> c.equalsIgnoreCase(column))) {
                    throw new IllegalArgumentException("The dataset has no column '" + column + "'.");
                }
            }
            d.setTelemetry(s.toJson());
            datasets.save(d);
            return ResponseEntity.ok(Map.of("settings", s.toMap()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    /** The shape whose OpenTelemetry columns the dataset has, with them mapped; empty when none fits. */
    static Optional<TelemetrySettings> suggest(List<String> columns) {
        Set<String> have = new HashSet<>();
        columns.forEach(c -> have.add(c.toLowerCase(Locale.ROOT)));
        for (TelemetryShape shape : List.of(TelemetryShape.SPANS, TelemetryShape.LOGS, TelemetryShape.METRICS)) {
            Map<String, String> mapped = new LinkedHashMap<>();
            boolean fits = true;
            for (TelemetryShape.Role r : shape.roles()) {
                Optional<String> col = columns.stream().filter(c -> c.equalsIgnoreCase(r.otelColumn())).findFirst();
                if (col.isPresent()) mapped.put(r.key(), col.get());
                else if (r.required()) fits = false;
            }
            if (fits) return Optional.of(new TelemetrySettings(shape, mapped, "ns", List.of()));
        }
        return Optional.empty();
    }

    private static List<Map<String, Object>> roles() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (TelemetryShape shape : TelemetryShape.values()) {
            for (TelemetryShape.Role r : shape.roles()) {
                out.add(Map.of("shape", shape.wireName(), "role", r.key(), "required", r.required(), "map", r.map(),
                        "otel", r.otelColumn()));
            }
        }
        return out;
    }

    private Dataset dataset(Long id) {
        return datasets.findById(id).orElseThrow(() -> new EntityNotFoundException("Dataset not found: " + id));
    }

    private static List<String> columns(Dataset d) {
        return d.getColumns().stream().map(DatasetColumn::getName).filter(Objects::nonNull).toList();
    }
}
