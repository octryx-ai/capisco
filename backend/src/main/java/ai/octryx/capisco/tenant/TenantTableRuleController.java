package ai.octryx.capisco.tenant;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Maintenance of the table rules of a data source - what applies to which table in matters of the tenant. */
@RestController
@RequestMapping("/api/datasources/{datasourceId}/tenant-table-rules")
@PreAuthorize("hasRole('ADMIN')")
public class TenantTableRuleController {

    private final TenantTableRuleService service;

    public TenantTableRuleController(TenantTableRuleService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<TenantTableRule>> all(@PathVariable Long datasourceId) {
        return ResponseEntity.ok(service.all(datasourceId));
    }

    /**
     * The tables that have run through unfiltered since the start because nothing is configured for
     * them - table name mapped to the missing column.
     */
    @GetMapping("/open")
    public ResponseEntity<Map<String, String>> open(@PathVariable Long datasourceId) {
        return ResponseEntity.ok(service.openItems(datasourceId));
    }

    /**
     * The tables that were read and have rows without a tenant - the work list for the decision
     * "applies to all" or "data error".
     */
    @GetMapping("/global-row-candidates")
    public ResponseEntity<List<TenantBindingResolver.GlobalRowCandidate>> globalRows(
            @PathVariable Long datasourceId) {
        return ResponseEntity.ok(service.globalRows(datasourceId));
    }

    @PostMapping
    public ResponseEntity<?> save(@PathVariable Long datasourceId,
                                       @Valid @RequestBody TenantTableRule rule) {
        return ResponseEntity.ok(service.save(datasourceId, rule));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long datasourceId, @PathVariable Long id) {
        service.delete(datasourceId, id);
        return ResponseEntity.noContent().build();
    }
}
