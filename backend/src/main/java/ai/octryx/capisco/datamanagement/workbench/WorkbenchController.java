package ai.octryx.capisco.datamanagement.workbench;

import ai.octryx.capisco.datamanagement.datasource.service.KeyValueService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * The dataset workbench: two halves, because the two stores are different. Pretending a key-value
 * store is a table with a WHERE clause is how a workbench becomes useless for both.
 */
@RestController
@RequestMapping("/api/workbench")
@PreAuthorize("hasRole('ADMIN')")
public class WorkbenchController {

    private final WorkbenchService workbench;
    private final KeyValueService keyValue;
    private final ai.octryx.capisco.datamanagement.datasource.service
            .PooledDataSourceProvider pools;

    public WorkbenchController(WorkbenchService workbench, KeyValueService keyValue,
                               ai.octryx.capisco.datamanagement.datasource.service
                                       .PooledDataSourceProvider pools) {
        this.workbench = workbench;
        this.keyValue = keyValue;
        this.pools = pools;
    }

    /** How busy the connection pools are. Worth a screen of its own more than it looks. */
    @GetMapping("/pools")
    public Map<String, Object> pools() {
        java.util.List<Map<String, Object>> rows = pools.status();
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("pools", rows);
        long waiting = rows.stream()
                .filter(r -> r.get("waiting") instanceof Number n && n.intValue() > 0).count();
        body.put("message", rows.isEmpty()
                ? "No pool is open yet - one is built the first time a data source is used."
                : rows.size() + " pool" + (rows.size() == 1 ? "" : "s") + " open"
                        + (waiting > 0
                                ? ", and " + waiting + " of them " + (waiting == 1 ? "has" : "have")
                                        + " something queuing for a connection."
                                : ", none of them with anything queuing."));
        return body;
    }

    /** Runs a reading statement. */
    @PostMapping("/{dataSourceId}/query")
    public Map<String, Object> query(@PathVariable("dataSourceId") long dataSourceId,
                                     @RequestBody Statement statement) {
        return workbench.run(dataSourceId, statement.sql(), statement.limit());
    }

    /** The plan for a statement - estimated, or measured when asked. */
    @PostMapping("/{dataSourceId}/explain")
    public Map<String, Object> explain(@PathVariable("dataSourceId") long dataSourceId,
                                       @RequestParam(name = "analyse", defaultValue = "false")
                                       boolean analyse,
                                       @RequestBody Statement statement) {
        return workbench.explain(dataSourceId, statement.sql(), analyse);
    }

    /** The source's engine and whether it can show a plan, and a measured one. */
    @GetMapping("/{dataSourceId}/engine")
    public Map<String, Object> engine(@PathVariable("dataSourceId") long dataSourceId) {
        return workbench.engine(dataSourceId);
    }

    public record Statement(String sql, Integer limit) {
    }

    /**
     * Keeps the statement in the box as a dataset.
     *
     * <p>A console whose work cannot be kept is a console whose queries get
     * retyped somewhere else, slightly differently.
     */
    @PostMapping("/{dataSourceId}/save-as-dataset")
    public Map<String, Object> saveAsDataset(@PathVariable("dataSourceId") long dataSourceId,
                                             @RequestBody SaveRequest request) {
        return workbench.saveAsDataset(dataSourceId, request.name(), request.description(),
                request.sql());
    }

    public record SaveRequest(String name, String description, String sql) {
    }

    @GetMapping("/{dataSourceId}/tables")
    public List<Map<String, Object>> tables(@PathVariable("dataSourceId") long dataSourceId,
                                            @RequestParam(name = "schema", required = false)
                                            String schema) {
        return workbench.tables(dataSourceId, schema);
    }

    @GetMapping("/{dataSourceId}/columns")
    public List<Map<String, Object>> columns(@PathVariable("dataSourceId") long dataSourceId,
                                             @RequestParam(name = "schema", required = false)
                                             String schema,
                                             @RequestParam("table") String table) {
        return workbench.columns(dataSourceId, schema, table);
    }

    /**
     * The key-value half, reading only: a thin pass to the existing key-value service, without a
     * common vocabulary over the stores.
     */
    @PostMapping("/{dataSourceId}/kv")
    public Map<String, Object> keyValue(@PathVariable("dataSourceId") long dataSourceId,
                                        @RequestBody Map<String, Object> request) {
        String operation = String.valueOf(request.get("operation")).toUpperCase(
                java.util.Locale.ROOT);
        if (!READING.contains(operation)) {
            throw new IllegalArgumentException("The workbench reads. '" + operation + "' changes"
                    + " data, and changing data goes through the write path with its own"
                    + " approval - not through a console.");
        }
        Object answer = keyValue.read(dataSourceId, request);
        return Map.of("operation", operation, "result", answer);
    }

    /** What counts as reading in each of the two stores. */
    private static final java.util.Set<String> READING =
            java.util.Set.of("GET", "HGETALL", "SCAN", "GET_ITEM", "QUERY", "KEYS", "TTL",
                    "EXISTS", "TYPE");

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> badRequest(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("message", String.valueOf(e.getMessage())));
    }

    /** A failure from the database, said plainly. */
    @ExceptionHandler(RuntimeException.class)
    public ResponseEntity<Map<String, Object>> failed(RuntimeException e) {
        Throwable cause = e;
        while (cause.getCause() != null && cause.getCause() != cause) {
            cause = cause.getCause();
        }
        return ResponseEntity.badRequest().body(Map.of("message", String.valueOf(
                cause.getMessage() == null ? e.toString() : cause.getMessage())));
    }
}
