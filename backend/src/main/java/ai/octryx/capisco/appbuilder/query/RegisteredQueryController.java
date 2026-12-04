package ai.octryx.capisco.appbuilder.query;

import ai.octryx.capisco.datamanagement.dataset.controller.DatasetController;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * POST /api/appbuilder/v2/pages/{id}/run - read data through a statement registered in the published page.
 * See {@link RegisteredQueryService}; answers like POST /api/datasets/{id}/query.
 */
@RestController
@RequestMapping("/api/appbuilder/v2/pages")
public class RegisteredQueryController {

    private final RegisteredQueryService service;

    public RegisteredQueryController(RegisteredQueryService service) {
        this.service = service;
    }

    @PostMapping("/{id}/run")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> run(@PathVariable Long id, @RequestBody RegisteredQueryService.RunRequest request) {
        try {
            return ResponseEntity.ok(service.run(id, request));
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.status(404).body(e.getMessage());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (AccessDeniedException e) {
            throw e;
        } catch (Exception e) {
            return DatasetController.queryFailure(e);
        }
    }
}
