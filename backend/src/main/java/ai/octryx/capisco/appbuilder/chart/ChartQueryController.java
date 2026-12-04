package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.datamanagement.dataset.controller.DatasetController;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.function.Supplier;

/**
 * Chart queries: registered runs for viewers, preview / explain / fields for the builder. Errors answer like {@code
 * POST /pages/{id}/run}.
 */
@RestController
@RequestMapping("/api/appbuilder/v2")
public class ChartQueryController {

    private final ChartQueryService service;

    public ChartQueryController(ChartQueryService service) {
        this.service = service;
    }

    @PostMapping("/pages/{id}/chart")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> run(@PathVariable Long id, @RequestBody ChartQueryService.RunRequest request) {
        return answer(() -> service.run(id, request));
    }

    @PostMapping("/pages/{id}/chart/drill")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> drill(@PathVariable Long id, @RequestBody ChartQueryService.DrillRequest request) {
        return answer(() -> service.drill(id, request));
    }

    @PostMapping("/chart/preview")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> preview(@RequestBody Map<String, Object> body) {
        return answer(() -> service.preview(PreviewBody.of(body)));
    }

    @PostMapping("/chart/preview/drill")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> previewDrill(@RequestBody Map<String, Object> body) {
        return answer(() -> service.previewDrill(PreviewBody.of(body)));
    }

    @PostMapping("/chart/explain")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> explain(@RequestBody Map<String, Object> body) {
        return answer(() -> service.explain(PreviewBody.of(body)));
    }

    @GetMapping("/chart/datasets/{id}/fields")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> fields(@PathVariable Long id, @RequestParam(required = false) Long pageId) {
        return answer(() -> service.fields(id, pageId));
    }

    private static ResponseEntity<?> answer(Supplier<Object> call) {
        try {
            return ResponseEntity.ok(call.get());
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.status(404).body(Map.of("error", String.valueOf(e.getMessage())));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(e.getMessage())));
        } catch (AccessDeniedException e) {
            throw e;
        } catch (Exception e) {
            return DatasetController.queryFailure(e);
        }
    }
}
