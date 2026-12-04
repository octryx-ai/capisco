package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.datamanagement.dataset.service.QueryErrorDiagnosis;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Page check stage 0: runs one stored page query with {@code limit 1}; whoever may see the page may check it, and the
 * monitor label comes from the server. A database rejection is the check's result (200, interpreted by {@link
 * QueryErrorDiagnosis}), not its failure.
 */
@RestController
@RequestMapping("/api/appbuilder/v2/pages/{pageId}/check")
public class PageCheckController {

    private static final Logger log = LoggerFactory.getLogger(PageCheckController.class);

    /** A check run only wants to know WHETHER the query works - one row is enough. */
    private static final int ROWS_FOR_THE_CHECK = 1;

    /** Length of the origin detail in the log. */
    private static final int LABEL_MAX = 200;

    private final AppBuilderPageRepository pageRepo;
    private final AppBuilderPageAccessService access;
    private final DatasetQueryService queryService;

    public PageCheckController(AppBuilderPageRepository pageRepo,
                                    AppBuilderPageAccessService access,
                                    DatasetQueryService queryService) {
        this.pageRepo = pageRepo;
        this.access = access;
        this.queryService = queryService;
    }

    @PostMapping("/query")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> query(@PathVariable Long pageId, @RequestBody Map<String, Object> body) {
        Optional<AppBuilderPage> page = pageRepo.findById(pageId);
        if (page.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        // The check runs the SQL it is given, so it is a builder's tool: whoever
        // may EDIT the page (a viewer reads only through the
        // statements registered in the published page). It runs in the name of
        // the user who pressed the button - with THEIR tenant scope.
        access.require(pageId, Permission.EDIT);

        String sql = text(body.get("sql"));
        Long datasetId = number(body.get("datasetId"));
        String label = text(body.get("label"));
        if (sql == null || datasetId == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "sql and datasetId are mandatory"));
        }

        String origin = truncate((page.get().getName() == null ? "Page " + pageId : page.get().getName())
                + (label == null ? "" : " / " + label));

        QueryRequestDTO request = new QueryRequestDTO(sql);
        request.setLimit(ROWS_FOR_THE_CHECK);

        long start = System.currentTimeMillis();
        QueryMonitorService.setOrigin(QueryMonitorService.ORIGIN_PAGE_CHECK, origin);
        try {
            QueryResultDTO result = queryService.executeQuery(datasetId, request);
            Map<String, Object> response = header("GREEN", start);
            response.put("rows", result.getTotalRows());
            // The statement that was REALLY issued: including tenant filter and
            // row permissions. Without it the page author hunts for a mistake in
            // a text that never reached the database in that form.
            response.put("sql", result.getQuery());
            return ResponseEntity.ok(response);
        } catch (EntityNotFoundException e) {
            // The configured data source no longer exists - that is a
            // configuration error of the page, not an environment problem.
            Map<String, Object> response = header("RED", start);
            response.put("message", "The dataset referenced by this tile does not exist (id " + datasetId + ").");
            response.put("messageKey", "pageCheck.error.datasetMissing");
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            // Rejected by the query path (not a SELECT, forbidden keyword,
            // several statements). Also the page author's job to fix.
            Map<String, Object> response = header("RED", start);
            response.put("message", e.getMessage());
            return ResponseEntity.ok(response);
        } catch (org.springframework.security.access.AccessDeniedException e) {
            // Permissions are not a finding about the query - the check run
            // simply has nothing to say here.
            Map<String, Object> response = header("GREY", start);
            response.put("message", e.getMessage());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Optional<QueryErrorDiagnosis> diagnose = QueryErrorDiagnosis.interpret(e);
            if (diagnose.isPresent()) {
                QueryErrorDiagnosis d = diagnose.get();
                Map<String, Object> response = header("RED", start);
                response.put("message", d.message());
                response.put("messageKey", d.i18nKey());
                response.put("kind", d.kind().name());
                response.put("identifier", d.identifier() == null ? "" : d.identifier());
                response.put("sqlState", d.sqlState());
                response.put("databaseMessage", d.databaseMessage() == null ? "" : d.databaseMessage());
                return ResponseEntity.ok(response);
            }
            // Not a query error: connection gone, timeout, data source not
            // reachable. Turning that into a red result would be a false
            // statement about the page.
            log.info("Check of page {} could not run a query: {}", pageId, e.getMessage());
            Map<String, Object> response = header("GREY", start);
            response.put("message", e.getMessage());
            return ResponseEntity.ok(response);
        } finally {
            // The thread is reused - without clearing it the next query on that
            // thread would carry the label of this check run.
            QueryMonitorService.clearOrigin();
        }
    }

    private static Map<String, Object> header(String outcome, long start) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("outcome", outcome);
        m.put("durationMs", System.currentTimeMillis() - start);
        return m;
    }

    private static String text(Object value) {
        if (value == null) return null;
        String s = String.valueOf(value).trim();
        return s.isEmpty() ? null : s;
    }

    private static Long number(Object value) {
        String s = text(value);
        if (s == null) return null;
        try {
            return Long.valueOf(s);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String truncate(String s) {
        return s.length() > LABEL_MAX ? s.substring(0, LABEL_MAX) : s;
    }
}
