package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.service.ActionApprovalService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Four-eyes approvals for action buttons.
 *
 * POST   /api/approvals            raise a request (button with requiresApproval; rows, inputs, params, filters)
 * GET    /api/approvals            queue: own requests plus decidable ones
 * GET    /api/approvals/{id}       single view
 * GET    /api/approvals/pending-counts?pageId=  open requests per button
 * POST   /api/approvals/{id}/approve  approve plus server-side execution
 * POST   /api/approvals/{id}/reject   reject
 * POST   /api/approvals/{id}/cancel   withdrawn by the requester
 */
@RestController
@RequestMapping("/api/approvals")
public class ActionApprovalController {

    private final ActionApprovalService service;

    public ActionApprovalController(ActionApprovalService service) {
        this.service = service;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @SuppressWarnings("unchecked")
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        Long pageId = asLong(body.get("pageId"));
        String buttonId = str(body.get("buttonId"));
        if (pageId == null || buttonId == null || buttonId.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "pageId and buttonId are mandatory"));
        }
        List<Map<String, Object>> rows = body.get("rows") instanceof List<?> l
                ? (List<Map<String, Object>>) (List<?>) l : List.of();
        Map<String, Object> inputs = body.get("inputs") instanceof Map<?, ?> m
                ? (Map<String, Object>) m : Map.of();
        var saved = service.create(pageId, str(body.get("componentId")), buttonId, rows, inputs,
                ActionApprovalService.contextValues(body.get("params")),
                ActionApprovalService.contextValues(body.get("filters")));
        return ResponseEntity.status(201).body(service.view(saved.getId()));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> queue(@RequestParam(value = "status", required = false) String status) {
        return ResponseEntity.ok(service.queue(status));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> get(@PathVariable Long id) {
        return ResponseEntity.ok(service.view(id));
    }

    @GetMapping("/pending-counts")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> pendingCounts(@RequestParam("pageId") Long pageId) {
        return ResponseEntity.ok(service.pendingCounts(pageId));
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> approve(@PathVariable Long id,
                                     @RequestBody(required = false) Map<String, Object> body) {
        return ResponseEntity.ok(service.approve(id, comment(body)));
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> reject(@PathVariable Long id,
                                    @RequestBody(required = false) Map<String, Object> body) {
        return ResponseEntity.ok(service.reject(id, comment(body)));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> cancel(@PathVariable Long id) {
        return ResponseEntity.ok(service.cancel(id));
    }

    private static String comment(Map<String, Object> body) {
        return body != null ? str(body.get("comment")) : null;
    }

    private static String str(Object o) {
        return o != null ? String.valueOf(o) : null;
    }

    private static Long asLong(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.longValue();
        try {
            return Long.parseLong(String.valueOf(o).trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}
