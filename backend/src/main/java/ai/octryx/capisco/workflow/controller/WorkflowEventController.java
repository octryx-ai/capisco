package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.model.WorkflowEventWait;
import ai.octryx.capisco.workflow.service.WorkflowEventWaitService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Reports events to waiting flows: every flow waiting for the event continues. */
@RestController
@RequestMapping("/api/workflow-events")
public class WorkflowEventController {

    private final WorkflowEventWaitService service;

    public WorkflowEventController(WorkflowEventWaitService service) {
        this.service = service;
    }

    /** Body: eventName, correlationKey, payload; the response lists the flows that continued (empty: nobody waited). */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> publish(@RequestBody Map<String, Object> body) {
        Object name = body.get("eventName");
        if (name == null || String.valueOf(name).isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "eventName is required"));
        }
        @SuppressWarnings("unchecked")
        Map<String, Object> payload = body.get("payload") instanceof Map<?, ?> m
                ? (Map<String, Object>) m : Map.of();
        String mapping = body.get("correlationKey") == null
                ? null : String.valueOf(body.get("correlationKey"));

        List<Map<String, Object>> resumed =
                service.publish(String.valueOf(name), mapping, payload);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("eventName", name);
        response.put("correlationKey", mapping);
        response.put("resumed", resumed.size());
        response.put("workflows", resumed);
        return ResponseEntity.ok(response);
    }

    /** What is waiting for an event right now? */
    @GetMapping("/waiting")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> waiting() {
        return service.openWaits().stream().map(w -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("waitId", w.getWaitId());
            m.put("workflowId", w.getWorkflowId());
            m.put("workflowVersion", w.getWorkflowVersion());
            m.put("nodeId", w.getNodeId());
            m.put("eventName", w.getEventName());
            m.put("correlationKey", w.getCorrelationKey());
            m.put("waitUntil", w.getWaitUntil());
            m.put("createdAt", w.getCreatedAt());
            m.put("createdBy", w.getCreatedBy());
            return m;
        }).toList();
    }

    /** Cancel a wait without continuing the flow. */
    @PostMapping("/waiting/{waitId}/cancel")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> cancel(@PathVariable String waitId) {
        return service.cancel(waitId)
                ? ResponseEntity.ok(Map.of("waitId", waitId, "status", WorkflowEventWait.Status.CANCELLED))
                : ResponseEntity.notFound().build();
    }
}
