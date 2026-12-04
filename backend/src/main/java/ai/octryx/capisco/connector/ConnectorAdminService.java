package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.ConnectorException;

import ai.octryx.capisco.connector.ConnectorContract.Definition;
import ai.octryx.capisco.connector.ConnectorContract.DefinitionRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Registering connectors in the platform (ADMIN): save checks the registration exactly as the
 * registry will load it - service connection, installation policy, login, operations, roles -
 * so a saved connector is usable at once, and a refusal says why before anything is stored.
 */
@Service
public class ConnectorAdminService {

    private final ConnectorDefinitionStore store;
    private final ConnectorRegistry registry;
    private final ConnectorAudit audit;

    @Autowired
    public ConnectorAdminService(ConnectorDefinitionStore store, ConnectorRegistry registry,
                                 ai.octryx.capisco.audit.service.AuditTrailService trail) {
        this(store, registry, (action, id, details) -> trail.record(action, "CONNECTOR_DEFINITION", id, details));
    }

    public ConnectorAdminService(ConnectorDefinitionStore store, ConnectorRegistry registry, ConnectorAudit audit) {
        this.store = store;
        this.registry = registry;
        this.audit = audit;
    }

    public List<Definition> definitions() {
        return store.all();
    }

    public Definition definition(String targetRef) {
        return store.find(targetRef).orElseThrow(() -> new ConnectorException(HttpStatus.NOT_FOUND.value(), "notFound", "Unknown connector"));
    }

    /** Create ({@code expectedRevision} 0) or change (current revision). */
    public Definition save(String targetRef, DefinitionRequest r, String actor) {
        return save(targetRef, r, actor, null);
    }

    /** {@code uuidForNew}: keeps the stable id of a registration imported from another environment. */
    public Definition save(String targetRef, DefinitionRequest r, String actor, String uuidForNew) {
        if (r == null) throw new ConnectorException(HttpStatus.BAD_REQUEST.value(), "invalidRequest", "Request required");
        long expected = r.expectedRevision() == null ? 0 : r.expectedRevision();
        var existing = store.find(targetRef);
        if (expected == 0 && existing.isPresent()) throw new ConnectorException(HttpStatus.CONFLICT.value(), "refTaken", "A connector with this name exists");
        if (expected != 0 && existing.isEmpty()) throw new ConnectorException(HttpStatus.NOT_FOUND.value(), "notFound", "Unknown connector");
        String uuid = existing.map(Definition::uuid).orElse(uuidForNew != null && uuidForNew.matches("[0-9a-f-]{36}")
                ? uuidForNew : UUID.randomUUID().toString());
        var d = new Definition(targetRef, uuid, r.connector() == null ? "rest" : r.connector(),
                text(r.label(), targetRef), r.serviceConnection(),
                r.operations() == null ? List.of() : r.operations(),
                r.readRoles() == null ? List.of() : r.readRoles(), r.writeRoles() == null ? List.of() : r.writeRoles(),
                r.active() == null || r.active(), expected, actor, null);
        registry.verify(d);
        var saved = store.save(d, expected)
                .orElseThrow(() -> new ConnectorException(HttpStatus.CONFLICT.value(), "revisionConflict", "Someone else changed this connector - reload"));
        audit.record(expected == 0 ? "CONNECTOR_DEFINITION_CREATED" : "CONNECTOR_DEFINITION_CHANGED", targetRef,
                "connector=" + saved.connector() + " serviceConnection=" + saved.serviceConnection()
                        + " operations=" + saved.operations().size() + " active=" + saved.active() + " revision=" + saved.revision());
        registry.invalidate();
        return saved;
    }

    public void delete(String targetRef, long expectedRevision, String actor) {
        definition(targetRef);
        if (!store.delete(targetRef, expectedRevision)) {
            throw new ConnectorException(HttpStatus.CONFLICT.value(), "revisionConflict", "Someone else changed this connector - reload");
        }
        audit.record("CONNECTOR_DEFINITION_DELETED", targetRef, "revision=" + expectedRevision + " by=" + actor);
        registry.invalidate();
    }

    /**
     * OpenAPI import (ADMIN): proposals for the operations editor - nothing is saved. The document
     * comes as text, or is loaded through a service connection (policy applies).
     */
    public ai.octryx.capisco.connector.rest.OpenApiImport.Preview openApi(String spec, String serviceConnection,
                                                                                       String specPath, String actor) {
        String text = spec;
        String source = "pasted";
        if ((text == null || text.isBlank()) && serviceConnection != null && !serviceConnection.isBlank()) {
            byte[] body = registry.fetch(serviceConnection, specPath);
            if (body.length > ai.octryx.capisco.connector.rest.OpenApiImport.MAX_SPEC_BYTES) {
                throw new ConnectorException(org.springframework.http.HttpStatus.BAD_REQUEST.value(), "openapiTooLarge", "The document is larger than 1 MiB");
            }
            text = new String(body, java.nio.charset.StandardCharsets.UTF_8);
            source = "service connection " + serviceConnection + " path " + specPath;
        }
        var preview = ai.octryx.capisco.connector.rest.OpenApiImport.preview(text);
        audit.record("CONNECTOR_OPENAPI_PREVIEW", "openapi", "source=" + source + " operations=" + preview.operations().size()
                + " by=" + actor);
        return preview;
    }

    public ConnectorContract.TestResult test(String operation, Map<String, Object> params, Integer limit) {
        int n = limit == null ? 10 : Math.max(1, Math.min(limit, 20));
        return registry.test(operation, params == null ? Map.of() : params, n);
    }

    private static String text(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }
}
