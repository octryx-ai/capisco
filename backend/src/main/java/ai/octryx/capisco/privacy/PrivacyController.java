package ai.octryx.capisco.privacy;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Masking of personal data: the header switch at {@code /me} (403 when masking is mandatory), the per-field decisions
 * at {@code /fields} and the policies at {@code /policies} for ADMIN, and the page check's hints at
 * {@code /pages/{id}/check} for page editors.
 */
@RestController
@RequestMapping("/api/privacy")
public class PrivacyController {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final MaskingSwitch masking;
    private final PiiClassifications classifications;
    private final PrivacyPageCheck pageCheck;
    private final PersonalDataMasking data;
    private final AppBuilderPageAccessService access;
    private final DataSourceRepository dataSources;

    public PrivacyController(MaskingSwitch masking, PiiClassifications classifications, PrivacyPageCheck pageCheck,
                             PersonalDataMasking data, AppBuilderPageAccessService access,
                             DataSourceRepository dataSources) {
        this.masking = masking;
        this.classifications = classifications;
        this.pageCheck = pageCheck;
        this.data = data;
        this.access = access;
        this.dataSources = dataSources;
    }

    // ------------------------------------------------------------------ the switch

    @GetMapping("/me")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public MaskingSwitch.State me() {
        return masking.state();
    }

    public record Switch(Boolean masked) {
    }

    @PutMapping("/me")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> set(@RequestBody Switch body) {
        if (body == null || body.masked() == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "masked is required"));
        }
        try {
            return ResponseEntity.ok(masking.set(body.masked()));
        } catch (AccessDeniedException e) {
            return ResponseEntity.status(403).body(Map.of("error", "privacy.masking.mandatory",
                    "message", "Masking of personal data is mandatory for you."));
        }
    }

    // ------------------------------------------------------------------ per-field decisions

    @GetMapping("/fields")
    @PreAuthorize("hasRole('ADMIN')")
    public List<PiiFieldClassification> fields(@RequestParam(required = false) Long dataSourceId) {
        return classifications.list(dataSourceId);
    }

    public record Decision(Long dataSourceId, String table, String column, Boolean masked, String maskType,
                           String note) {
    }

    @PutMapping("/fields")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> decide(@RequestBody Decision d) {
        if (d == null || d.masked() == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "masked is required"));
        }
        if (d.dataSourceId() == null || dataSources.findById(d.dataSourceId()).isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown data source"));
        }
        MaskType type = MaskType.parse(d.maskType());
        if (d.masked() && d.maskType() != null && !d.maskType().isBlank() && type == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown mask type " + d.maskType()));
        }
        try {
            return ResponseEntity.ok(classifications.decide(d.dataSourceId(), d.table(), d.column(), d.masked(), type,
                    d.note(), access.currentUsername()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @DeleteMapping("/fields/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> undecide(@PathVariable Long id) {
        classifications.undecide(id);
        return ResponseEntity.noContent().build();
    }

    public record Review(Long dataSourceId, String table, List<String> columns) {
    }

    /**
     * The columns of one table as the data management shows them: the decision where there is one, the catalogue's
     * proposal where there is none.
     */
    @PostMapping("/fields/review")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> review(@RequestBody Review r) {
        String table = SqlLineage.normal(r.table());
        Map<String, PiiFieldClassification> decided = new HashMap<>();
        for (PiiFieldClassification c : classifications.list(r.dataSourceId())) {
            if (SqlLineage.tableMatches(c.getTableName(), table)) {
                decided.put(c.getColumnName(), c);
            }
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (String column : r.columns() == null ? List.<String>of() : r.columns()) {
            String name = SqlLineage.normal(column);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("column", column);
            PiiFieldClassification c = decided.get(name);
            row.put("decision", c);
            PiiSuggestions.Rule s = c == null ? PiiSuggestions.suggest(name) : null;
            if (s != null) {
                row.put("suggestion", Map.of("type", s.type().name(), "label", s.label(), "rule", s.id()));
            }
            out.add(row);
        }
        return out;
    }

    @GetMapping("/catalogue")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public List<Map<String, Object>> catalogue() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (PiiSuggestions.Rule r : PiiSuggestions.CATALOGUE) {
            out.add(Map.of("id", r.id(), "label", r.label(), "type", r.type().name(), "pattern", r.pattern().pattern()));
        }
        return out;
    }

    // ------------------------------------------------------------------ policies

    @GetMapping("/policies")
    @PreAuthorize("hasRole('ADMIN')")
    public List<PiiMaskingPolicy> policies() {
        return masking.listPolicies();
    }

    @PutMapping("/policies")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> savePolicy(@RequestBody PiiMaskingPolicy policy) {
        try {
            return ResponseEntity.ok(masking.savePolicy(policy));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @DeleteMapping("/policies/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deletePolicy(@PathVariable Long id) {
        masking.deletePolicy(id);
        return ResponseEntity.noContent().build();
    }

    // ------------------------------------------------------------------ page check

    /** Hints for the page's working revision - for whoever may edit the page. */
    @GetMapping("/pages/{pageId}/check")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public List<PrivacyPageCheck.Hint> check(@PathVariable Long pageId) {
        access.require(pageId, Permission.EDIT);
        return pageCheck.check(data.workingLayout(pageId));
    }

    /** Hints for a layout the builder holds but has not saved. */
    @PostMapping("/pages/{pageId}/check")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> checkLayout(@PathVariable Long pageId, @RequestBody String layoutJson) {
        access.require(pageId, Permission.EDIT);
        try {
            return ResponseEntity.ok(pageCheck.check(JSON.readTree(layoutJson)));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "The layout is not JSON"));
        }
    }
}
