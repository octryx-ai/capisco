package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.ConnectorResponse;
import ai.octryx.capisco.moduleapi.connector.ConnectorTarget;

import java.net.URI;
import java.util.List;
import java.util.Map;

/**
 * A validated target: approved origin, its login and the HTTP access every connector shares - the
 * host's side of the module API's {@link ConnectorTarget}. Connectors call {@link #send}; they
 * never build a client, follow a redirect or read a credential themselves.
 */
public record ResolvedTarget(ConnectorContract.TargetConfig config, URI baseUri,
                             ConnectorContract.CredentialConfig credential, ConnectorHttp http,
                             ConnectorContract.ServiceAuth service, ConnectorPolicy policy,
                             ConnectorContract.Source source) implements ConnectorTarget {

    /** A deployment target (the original, simpler shape). */
    public ResolvedTarget(ConnectorContract.TargetConfig config, URI baseUri,
                          ConnectorContract.CredentialConfig credential, ConnectorHttp http) {
        this(config, baseUri, credential, http, null, null, ConnectorContract.Source.DEPLOYMENT);
    }

    @Override
    public String targetRef() {
        return config.targetRef();
    }

    @Override
    public List<Map<String, Object>> operations() {
        return config.operations() == null ? List.of() : config.operations();
    }

    @Override
    public AuthMode authMode() {
        if (service != null) return service.mode();
        return credential == null ? AuthMode.NONE : credential.authMode();
    }

    @Override
    public ConnectorResponse send(String method, String pathAndQuery, byte[] body) {
        return http.send(this, method, pathAndQuery, body);
    }

    @Override
    public ConnectorResponse send(String method, String pathAndQuery, byte[] body, String authorization) {
        return http.send(this, method, pathAndQuery, body, authorization);
    }

    @Override
    public ConnectorResponse sendWithHeaders(String method, String pathAndQuery, byte[] body, Map<String, String> headers) {
        return http.send(this, method, pathAndQuery, body, null, headers);
    }
}
