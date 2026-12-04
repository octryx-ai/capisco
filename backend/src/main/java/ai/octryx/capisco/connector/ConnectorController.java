package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.ConnectorException;

import ai.octryx.capisco.connector.ConnectorContract.Definition;
import ai.octryx.capisco.connector.ConnectorContract.DefinitionRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Connector administration (ADMIN): the catalogue for page and workflow authors, and the
 * registrations of the platform. No address, no secret and no credential file ever leaves
 * here - a registration names its service connection, which keeps them.
 */
@RestController
@RequestMapping("/api/connectors")
@PreAuthorize("hasRole('ADMIN')")
public class ConnectorController {

    public record TestRequest(String operation, Map<String, Object> params, Integer limit) {}

    /** {@code spec} as text, or {@code serviceConnection} + {@code specPath} to load it through that connection. */
    public record OpenApiRequest(String spec, String serviceConnection, String specPath) {}

    private final ConnectorRegistry registry;
    private final ConnectorAdminService admin;

    public ConnectorController(ConnectorRegistry registry, ConnectorAdminService admin) {
        this.registry = registry;
        this.admin = admin;
    }

    @GetMapping
    public ConnectorContract.Catalogue catalogue() {
        return registry.catalogue();
    }

    @GetMapping("/definitions")
    public List<Definition> definitions() {
        return admin.definitions();
    }

    @GetMapping("/definitions/{targetRef}")
    public Definition definition(@PathVariable String targetRef) {
        return admin.definition(targetRef);
    }

    @PutMapping("/definitions/{targetRef}")
    public Definition save(@PathVariable String targetRef, @RequestBody DefinitionRequest request, Authentication auth) {
        return admin.save(targetRef, request, auth == null ? "system" : auth.getName());
    }

    @DeleteMapping("/definitions/{targetRef}")
    public ResponseEntity<Void> delete(@PathVariable String targetRef, @RequestParam long expectedRevision, Authentication auth) {
        admin.delete(targetRef, expectedRevision, auth == null ? "system" : auth.getName());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/test")
    public ConnectorContract.TestResult test(@RequestBody TestRequest request) {
        if (request == null) throw new ConnectorException(org.springframework.http.HttpStatus.BAD_REQUEST.value(), "invalidRequest", "Request required");
        return admin.test(request.operation(), request.params(), request.limit());
    }

    @PostMapping("/openapi/preview")
    public ai.octryx.capisco.connector.rest.OpenApiImport.Preview openApi(@RequestBody OpenApiRequest request, Authentication auth) {
        if (request == null) throw new ConnectorException(org.springframework.http.HttpStatus.BAD_REQUEST.value(), "invalidRequest", "Request required");
        return admin.openApi(request.spec(), request.serviceConnection(), request.specPath(), auth == null ? "system" : auth.getName());
    }

    /** Refusals as {error, message}: the page translates {@code connectorAdmin.<code>}. */
    @ExceptionHandler(ConnectorException.class)
    public ResponseEntity<Map<String, String>> refused(ConnectorException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", "connectorAdmin." + e.code(),
                "message", e.getMessage() == null ? "" : e.getMessage()));
    }
}
