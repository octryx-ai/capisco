package ai.octryx.capisco.listmanager.controller;

import ai.octryx.capisco.listmanager.service.ListReleaseService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Sharing a list with tenants and user groups, as endpoints. ADMIN throughout, and not by habit: which tenant may use
 * which shared list is an access decision, so granting one is an act of the person who administers the installation
 * rather than of anybody who may edit lists.
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/list-manager/definitions/{id}/releases")
@CrossOrigin(origins = "*", maxAge = 3600)
public class ListReleaseController {

    private final ListReleaseService releases;

    public ListReleaseController(ListReleaseService releases) {
        this.releases = releases;
    }

    /** Every tenant and where they stand with this list. */
    @GetMapping
    public Map<String, Object> releases(@PathVariable("id") long id) {
        return releases.releasesOf(id);
    }

    /**
     * Gives the list to a tenant.
     *
     * @param group one group inside the tenant, or absent for the whole tenant
     */
    @PostMapping
    public Map<String, Object> grant(@PathVariable("id") long id,
                                     @RequestParam("tenantId") long tenantId,
                                     @RequestParam(name = "group", required = false) Long group) {
        return releases.grant(id, tenantId, group);
    }

    /**
     * Takes the list away from a tenant. The tenant's own entries are kept - the answer says how many - because losing
     * access to a list is not a reason to destroy a tenant's data.
     */
    @DeleteMapping
    public Map<String, Object> revoke(@PathVariable("id") long id,
                                      @RequestParam("tenantId") long tenantId,
                                      @RequestParam(name = "group", required = false) Long group) {
        return group == null ? releases.revoke(id, tenantId)
                             : releases.revokeGroup(id, tenantId, group);
    }

    /** An unknown list, an unknown tenant, or revoking a list from its owner. */
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> badRequest(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
    }
}
