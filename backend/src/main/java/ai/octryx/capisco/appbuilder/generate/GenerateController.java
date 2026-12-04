package ai.octryx.capisco.appbuilder.generate;

import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.service.UserContextService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Dashboard from a description: {@code POST /api/appbuilder/generate/propose} answers with decisions, questions and a
 * plan and saves nothing. Requires dataset access and, for an existing page, EDIT.
 */
@RestController
@RequestMapping("/api/appbuilder/generate")
@PreAuthorize("hasAnyRole('USER','ADMIN')")
public class GenerateController {

    private static final Logger log = LoggerFactory.getLogger(GenerateController.class);

    private final DatasetRepository datasets;
    private final UserContextService users;
    private final AppBuilderPageAccessService pages;

    public GenerateController(DatasetRepository datasets, UserContextService users,
                              AppBuilderPageAccessService pages) {
        this.datasets = datasets;
        this.users = users;
        this.pages = pages;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of("enabled", true);
    }

    @PostMapping("/propose")
    @Transactional(readOnly = true)
    public ResponseEntity<?> propose(@RequestBody Map<String, Object> body) {
        if (!users.hasDatasetAccess()) throw new AccessDeniedException("generate.denied");
        Long pageId = body.get("pageId") instanceof Number n ? n.longValue() : null;
        if (pageId != null && !pages.can(pageId, Permission.EDIT)) throw new AccessDeniedException("generate.denied");

        String prompt = body.get("prompt") == null ? "" : String.valueOf(body.get("prompt"));
        Map<String, String> answers = new LinkedHashMap<>();
        if (body.get("answers") instanceof Map<?, ?> m) {
            m.forEach((k, v) -> { if (k != null && v != null && answers.size() < 64) answers.put(String.valueOf(k), String.valueOf(v)); });
        }
        List<GeneratePlanner.Dataset> catalog = catalog();
        long start = System.nanoTime();
        GeneratePlanner.Result result = new GeneratePlanner(new AskingDecider()).propose(prompt, catalog, answers);
        long total = (System.nanoTime() - start) / 1_000_000;
        log.info("generate.propose status={} tiles={} questions={} decideMs={} datasets={}", result.status(),
            result.plan() == null ? 0 : ((List<?>) result.plan().get("tiles")).size(), result.questions().size(), total, catalog.size());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("proposalId", UUID.randomUUID().toString());
        out.put("status", result.status());
        out.put("title", result.title());
        out.put("decisions", result.decisions());
        out.put("questions", result.questions());
        out.put("plan", result.plan());
        out.put("timings", Map.of("decideMs", total));
        return ResponseEntity.ok(out);
    }

    /** Datasets as the planner sees them: names, descriptions, typed active columns. */
    private List<GeneratePlanner.Dataset> catalog() {
        List<GeneratePlanner.Dataset> out = new ArrayList<>();
        for (Dataset d : datasets.findAll()) {
            String source;
            try { source = GenerateSql.source(d.getTableName(), d.getQuery()); }
            catch (IllegalArgumentException e) { continue; }
            List<GeneratePlanner.Column> cols = new ArrayList<>();
            for (DatasetColumn c : d.getColumns()) {
                if (!c.isActive() || c.getName() == null) continue;
                cols.add(new GeneratePlanner.Column(c.getName(), typeOf(c.getName(), c.getDataType()),
                    c.getDescription() != null && !c.getDescription().isBlank() ? c.getDescription() : c.getDisplayName()));
            }
            if (cols.isEmpty()) continue;
            String dialect = d.getDataSource() == null ? "" : String.valueOf(d.getDataSource().getDriverClass());
            out.add(new GeneratePlanner.Dataset(String.valueOf(d.getId()), d.getName(), d.getDescription(), source, dialect, cols));
        }
        return out;
    }

    static String typeOf(String name, String dataType) {
        String t = dataType == null ? "" : dataType.toLowerCase(Locale.ROOT);
        String n = name.toLowerCase(Locale.ROOT);
        if (t.contains("time") || t.contains("date")) return "time";
        if (n.equals("id") || n.endsWith("_id") || name.endsWith("Id") || name.endsWith("ID")) return "id";
        if (t.matches(".*(int|num|dec|double|float|real|money|serial).*")) return "number";
        if (t.contains("bool")) return "category";
        return "category";
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> bad(IllegalArgumentException e) {
        String key = e.getMessage() != null && e.getMessage().startsWith("generate.") ? e.getMessage() : "generate.invalidPrompt";
        return error(HttpStatus.BAD_REQUEST, key);
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> unavailable(IllegalStateException e) {
        return error(HttpStatus.SERVICE_UNAVAILABLE, "generate.unavailable");
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> denied(AccessDeniedException e) {
        return error(HttpStatus.FORBIDDEN, "generate.denied");
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus status, String key) {
        return ResponseEntity.status(status).body(Map.of("messageKey", key));
    }
}
