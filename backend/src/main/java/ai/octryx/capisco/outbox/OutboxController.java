package ai.octryx.capisco.outbox;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** The outbox for administrators: what waits, what failed, and the decision on uncertain messages. */
@RestController
@RequestMapping("/api/outbox")
@PreAuthorize("hasRole('ADMIN')")
public class OutboxController {

    public record DecisionRequest(String decision) {
    }

    private final OutboxService outbox;

    public OutboxController(OutboxService outbox) {
        this.outbox = outbox;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(required = false) List<String> status,
                                          @RequestParam(defaultValue = "100") int limit) {
        List<OutboxStatus> statuses = status == null ? List.of() : status.stream()
                .map(s -> OutboxStatus.valueOf(s.trim().toUpperCase(Locale.ROOT))).toList();
        return outbox.list(statuses, limit).stream().map(m -> view(m, null)).toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> detail(@PathVariable long id) {
        return outbox.detail(id).map(d -> ResponseEntity.ok(view(d.message(), d.recipients())))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/decision")
    public Map<String, Object> decide(@PathVariable long id, @RequestBody DecisionRequest request,
                                      Authentication auth) {
        OutboxService.Decision decision = OutboxService.Decision.valueOf(
                String.valueOf(request.decision()).trim().toUpperCase(Locale.ROOT));
        outbox.decide(id, decision, auth.getName());
        return outbox.detail(id).map(d -> view(d.message(), d.recipients())).orElseThrow();
    }

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
    public ResponseEntity<Map<String, String>> refused(RuntimeException e) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", String.valueOf(e.getMessage())));
    }

    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<Map<String, String>> unknown(NoSuchElementException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", String.valueOf(e.getMessage())));
    }

    private static Map<String, Object> view(OutboxMessage m, List<OutboxRecipient> recipients) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", m.getId());
        out.put("channel", m.getChannel());
        out.put("idempotencyKey", m.getIdempotencyKey());
        out.put("status", m.getStatus().name());
        out.put("attempts", m.getAttempts());
        out.put("maxAttempts", m.getMaxAttempts());
        out.put("nextAttemptAt", m.getNextAttemptAt() == null ? null : m.getNextAttemptAt().toString());
        out.put("lastError", m.getLastError());
        out.put("sourceEntryId", m.getSourceEntryUid());
        out.put("createdAt", String.valueOf(m.getCreatedAt()));
        out.put("updatedAt", m.getUpdatedAt() == null ? null : m.getUpdatedAt().toString());
        if (recipients != null) {
            out.put("recipients", recipients.stream().map(r -> {
                Map<String, Object> line = new LinkedHashMap<>();
                line.put("address", r.getAddress());
                line.put("status", r.getStatus() == null ? "PENDING" : r.getStatus().name());
                line.put("detail", r.getDetail());
                return line;
            }).toList());
        }
        return out;
    }
}
