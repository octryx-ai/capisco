package ai.octryx.capisco.housekeeping;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Housekeeping, for an administrator only: every setting decides what stops existing. */
@RestController
@RequestMapping("/api/housekeeping")
@PreAuthorize("hasRole('ADMIN')")
public class HousekeepingController {

    private final HousekeepingService housekeeping;
    private final DatasetRetentionService datasetRules;

    public HousekeepingController(HousekeepingService housekeeping,
                                  DatasetRetentionService datasetRules) {
        this.housekeeping = housekeeping;
        this.datasetRules = datasetRules;
    }

    /** Every rule, what it is set to, and what it did last. */
    @GetMapping("/rules")
    public List<Map<String, Object>> rules() {
        return housekeeping.overview();
    }

    /**
     * What a setting would cost, before it is saved.
     *
     * <p>A GET because it changes nothing, and because somebody watching the
     * network tab while deciding whether to trust this screen should be able to
     * see that.
     */
    @GetMapping("/rules/{id}/preview")
    public Map<String, Object> preview(@PathVariable("id") String id,
                                       @RequestParam("keep") int keep) {
        return housekeeping.preview(id, keep);
    }

    @PostMapping("/rules/{id}")
    public Map<String, Object> decide(@PathVariable("id") String id,
                                      @RequestParam(name = "keep", required = false) Integer keep,
                                      @RequestParam(name = "enabled", required = false)
                                      Boolean enabled,
                                      @RequestParam(name = "dryRun", required = false)
                                      Boolean dryRun) {
        return housekeeping.decide(id, keep, enabled, dryRun, actor());
    }

    /** Run one rule now, rather than waiting for the night. */
    @PostMapping("/rules/{id}/run")
    public Map<String, Object> runOne(@PathVariable("id") String id) {
        return housekeeping.runOne(id);
    }

    @PostMapping("/run")
    public List<Map<String, Object>> runAll() {
        return housekeeping.runAll();
    }

    @GetMapping("/runs")
    public List<HousekeepingRun> runs(@RequestParam(name = "limit", defaultValue = "50") int limit) {
        return housekeeping.history(limit);
    }

    /* ------------------------------------------- rules somebody wrote themselves */

    /** The authored rules in their editable shape (table, column, condition), unlike {@code /rules}. */
    @GetMapping("/dataset-rules")
    public List<Map<String, Object>> datasetRules() {
        return datasetRules.list();
    }

    @PostMapping("/dataset-rules")
    public Map<String, Object> saveDatasetRule(@RequestBody Map<String, Object> body) {
        return datasetRules.save(body, actor());
    }

    @DeleteMapping("/dataset-rules/{uuid}")
    public Map<String, Object> deleteDatasetRule(@PathVariable("uuid") String uuid) {
        datasetRules.delete(uuid);
        return Map.of("uuid", uuid, "deleted", true);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> refused(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
    }

    private static String actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null || auth.getName() == null ? "unknown" : auth.getName();
    }
}
