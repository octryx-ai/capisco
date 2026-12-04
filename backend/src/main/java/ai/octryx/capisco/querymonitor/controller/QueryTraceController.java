package ai.octryx.capisco.querymonitor.controller;

import ai.octryx.capisco.querymonitor.service.TraceService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** Recorded calls with their spans: where the time goes over the whole call, not only in the database. */
@RestController
@RequestMapping("/api/query-monitor")
public class QueryTraceController {

    private final TraceService tracing;

    public QueryTraceController(TraceService tracing) {
        this.tracing = tracing;
    }

    @GetMapping("/trace")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> traces() {
        List<Map<String, Object>> allEntries = new ArrayList<>();
        for (var v : tracing.traces()) {
            Map<String, Object> z = new LinkedHashMap<>();
            z.put("id", v.id);
            z.put("name", v.name);
            z.put("startedAt", v.start);
            z.put("totalMs", v.totalMs);
            z.put("user", v.user);
            List<Map<String, Object>> parts = new ArrayList<>();
            for (var s : v.spans) {
                Map<String, Object> t = new LinkedHashMap<>();
                t.put("name", s.name);
                t.put("kind", s.kind.name());
                t.put("depth", s.depths);
                t.put("offsetMs", s.offsetMs);
                t.put("ms", s.durationMs);
                t.put("note", s.hint);
                parts.add(t);
            }
            z.put("spans", parts);
            allEntries.add(z);
        }
        return Map.of("enabled", tracing.isOn(), "minMs", tracing.getMinimumMs(),
                      "traces", allEntries);
    }

    /** Switch on and off. The default is OFF - one measures on suspicion. */
    @PostMapping("/trace/toggle")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> toggle(@RequestBody Map<String, Object> body) {
        tracing.toggle(Boolean.TRUE.equals(body.get("enabled")));
        if (body.get("minMs") instanceof Number n) {
            tracing.setMinimumMs(n.longValue());
        }
        return Map.of("enabled", tracing.isOn(), "minMs", tracing.getMinimumMs());
    }

    @PostMapping("/trace/clear")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> clear() {
        tracing.clear();
        return Map.of("cleared", true);
    }
}
