package ai.octryx.capisco.connector;

import ai.octryx.capisco.appbuilder.provider.PageProviderContract;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.OperationKind;

import java.util.List;
import java.util.Map;

/**
 * Types of the connector framework. A connector describes what it can do; WHERE it does it (origin,
 * credentials, who may read or write) is server configuration only.
 */
public final class ConnectorContract {

    private ConnectorContract() {}

    /** Where a target comes from: the deployment configuration or the platform registry. */
    public enum Source { DEPLOYMENT, PLATFORM }

    /**
     * The login of a platform target, taken from its service connection at call time - so a
     * secret changed in the platform applies to the next call. {@code secret} is a supplier on
     * purpose: the value is fetched only inside the HTTP call and never kept in a view.
     */
    public record ServiceAuth(String connection, AuthMode mode, String headerName, String username,
                              java.util.function.Supplier<String> secret, Integer timeoutMs) {}

    /**
     * A connector registered in the platform. Address and login live in the referenced service
     * connection ({@code serviceConnection} = its name) and are never duplicated here.
     */
    public record Definition(String targetRef, String uuid, String connector, String label,
                             String serviceConnection, List<Map<String, Object>> operations, List<String> readRoles,
                             List<String> writeRoles, boolean active, long revision, String updatedBy, String updatedAt) {}

    // Plain maps at the HTTP boundary: Spring Boot 4 (de)serialises bodies with Jackson 3, which
    // cannot build Jackson 2 JsonNode. Operations stay plain JSON values all the way to the connector.
    /** Save request of the admin page; {@code expectedRevision} 0 = create. The name comes from the path. */
    @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
    public record DefinitionRequest(String connector, String label, String serviceConnection,
                                    List<Map<String, Object>> operations, List<String> readRoles, List<String> writeRoles,
                                    Boolean active, Long expectedRevision) {}

    /** Result of the admin "Test" of a READ operation: first rows only. */
    public record TestResult(String operation, List<String> columns, List<Map<String, Object>> rows, boolean hasMore) {}

    /**
     * One configured target ({@code app.connectors.targets-json}). {@code operations} is
     * connector-specific configuration as plain JSON values (the REST connector declares its calls
     * there).
     */
    public record TargetConfig(String targetRef, String connector, String label,
                               String environment, String baseUrl, String credentialRef,
                               List<String> readRoles, List<String> writeRoles, List<Map<String, Object>> operations) {}

    /** Credentials come from files mounted into the pod, never from the database or the browser. */
    public record CredentialConfig(String credentialRef, AuthMode authMode, String tokenFile,
                                   String usernameFile, String passwordFile, String headerName, String headerFile) {}

    // ---- catalogue (GET /api/connectors, ADMIN) ----

    public record ConnectorView(String id, String label, List<AuthMode> authModes, List<FixedOperationView> fixedOperations) {}

    /** An operation a connector brings itself; the admin switches it on per registration. */
    public record FixedOperationView(String id, OperationKind kind, String label) {}

    public record TargetView(String targetRef, String connector, String label, String environment,
                             AuthMode authMode, List<String> readRoles, List<String> writeRoles, String problem,
                             Source source, String serviceConnection, boolean active) {}

    public record OperationView(String id, String targetRef, OperationKind kind, String label, String description,
                                List<PageProviderContract.ParamView> params, List<PageProviderContract.ColumnView> columns) {}

    public record Catalogue(List<ConnectorView> connectors, List<TargetView> targets, List<OperationView> operations,
                            ConnectorPolicy.View policy) {}
}
