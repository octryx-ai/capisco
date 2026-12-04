package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.ApprovalPolicy;
import ai.octryx.capisco.appbuilder.model.ApprovalPolicy.TargetType;
import ai.octryx.capisco.appbuilder.service.ApprovalPolicyService;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Maintenance of the endpoint-side approval policies (ADMIN only).
 *
 * GET    /api/approval-policies          list
 * POST   /api/approval-policies          upsert {targetType, targetId|null, enabled, note}
 * DELETE /api/approval-policies/{id}
 */
@RestController
@RequestMapping("/api/approval-policies")
public class ApprovalPolicyController {

    private final ApprovalPolicyService service;
    private final AppBuilderPageAccessService access;

    public ApprovalPolicyController(ApprovalPolicyService service, AppBuilderPageAccessService access) {
        this.service = service;
        this.access = access;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> list() {
        return ResponseEntity.ok(service.list().stream().map(this::toMap).toList());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> upsert(@RequestBody Map<String, Object> body) {
        String rawType = body.get("targetType") != null ? String.valueOf(body.get("targetType")) : null;
        TargetType type;
        try {
            type = TargetType.valueOf(String.valueOf(rawType).trim().toUpperCase());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "targetType has to be DATASET_WRITE or KV_WRITE"));
        }
        Long targetId = null;
        Object rawId = body.get("targetId");
        if (rawId != null && !String.valueOf(rawId).isBlank()) {
            try {
                targetId = Long.parseLong(String.valueOf(rawId).trim());
            } catch (NumberFormatException e) {
                return ResponseEntity.badRequest().body(Map.of("error", "targetId has to be a number (or empty = all)"));
            }
        }
        boolean enabled = !(body.get("enabled") instanceof Boolean b) || b;
        String note = body.get("note") != null ? String.valueOf(body.get("note")) : null;
        return ResponseEntity.ok(toMap(service.upsert(type, targetId, enabled, note, access.currentUsername())));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    private Map<String, Object> toMap(ApprovalPolicy p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("targetType", p.getTargetType() != null ? p.getTargetType().name() : null);
        m.put("targetId", p.getTargetId());
        m.put("enabled", p.isEnabled());
        m.put("note", p.getNote());
        m.put("createdBy", p.getCreatedBy());
        m.put("createdAt", p.getCreatedAt() != null ? p.getCreatedAt().toString() : null);
        return m;
    }
}
