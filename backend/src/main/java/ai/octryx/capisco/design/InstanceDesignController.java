package ai.octryx.capisco.design;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.audit.service.AuditTrailService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.*;

/** Deployment database singleton. Not tenant, user, application or Builder theme state. */
@RestController
@RequestMapping("/api/instance-design")
@PreAuthorize("isAuthenticated()")
public class InstanceDesignController {
    /** Light-mode colours: always set (defaults are seeded). */
    private static final List<String> BASE_KEYS =
            List.of(
                    "headerBackground",
                    "headerText",
                    "sidebarBackground",
                    "sidebarText",
                    "shellBorder",
                    "navigationSurface",
                    "navigationHover",
                    "accent");

    /**
     * Every base key has an optional dark-mode twin ("headerBackgroundDark", ...) the client
     * derives when absent. Sending null or "" clears the twin again.
     */
    private static final Set<String> DARK_KEYS =
            BASE_KEYS.stream()
                    .map(key -> key + "Dark")
                    .collect(java.util.stream.Collectors.toUnmodifiableSet());

    private static final Set<String> COLOR_KEYS;
    static { Set<String> all = new HashSet<>(BASE_KEYS); all.addAll(DARK_KEYS); COLOR_KEYS = Collections.unmodifiableSet(all); }
    private static final String HEX = "^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$";
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper = new ObjectMapper();
    private final AuditTrailService audit;
    public InstanceDesignController(JdbcTemplate jdbc, AuditTrailService audit) { this.jdbc=jdbc; this.audit=audit; }
    public record DesignPayload(Map<String,Object> tokens, Long revision) {}
    @GetMapping
    public DesignPayload read() throws Exception {
        Map<String, Object> row =
                jdbc.queryForMap("SELECT tokens, revision FROM instance_design WHERE id = 1");
        return new DesignPayload(
                mapper.readValue((String) row.get("tokens"), new TypeReference<>() {}),
                ((Number) row.get("revision")).longValue());
    }
    @PutMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<?> save(@RequestBody DesignPayload payload) throws Exception {
        Map<String,Object> changes=payload.tokens();
        if (changes == null || payload.revision() == null || payload.revision() < 0)
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "tokens and revision are required"));
        if (!COLOR_KEYS.containsAll(changes.keySet()))
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Unknown instance design property"));
        if (changes.size() > 64)
            return ResponseEntity.badRequest().body(Map.of("error", "Too many design properties"));
        for (String key : changes.keySet()) {
            Object value = changes.get(key);
            boolean clearsDark = DARK_KEYS.contains(key) && (value == null || "".equals(value));
            if (!clearsDark && (!(value instanceof String color) || !color.matches(HEX)))
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Invalid hex colour: " + key));
        }
        Map<String, Object> row =
                jdbc.queryForMap(
                        "SELECT tokens, revision FROM instance_design WHERE id = 1 FOR UPDATE");
        long revision=((Number)row.get("revision")).longValue();
        if (payload.revision() != revision)
            return ResponseEntity.status(409)
                    .body(
                            Map.of(
                                    "error",
                                    "Design was changed; reload before saving",
                                    "revision",
                                    revision));
        Map<String, Object> stored =
                mapper.readValue((String) row.get("tokens"), new TypeReference<>() {});
        // Preserve opaque existing settings. This endpoint only changes its colour keys;
        // a cleared dark twin is removed so the client derives it again.
        for (String key : changes.keySet()) {
            Object value = changes.get(key);
            if (value == null || "".equals(value)) stored.remove(key); else stored.put(key, value);
        }
        String json=mapper.writeValueAsString(stored);
        jdbc.update(
                "UPDATE instance_design SET tokens = ?, revision = revision + 1 WHERE id = 1",
                json);
        audit.record("UPDATE","INSTANCE_DESIGN","1","Updated instance shell colours");
        return ResponseEntity.ok(read());
    }
}
