package ai.octryx.capisco.messaging;

import ai.octryx.capisco.connector.ConnectorPolicy;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.messaging.NetworkAccess;

import java.net.InetAddress;
import java.net.URI;
import java.util.List;
import java.util.function.Supplier;

/**
 * The connector egress policy applied to module connections. A host and port are judged like an https target on
 * that port, then resolved once; the module connects to exactly the returned addresses.
 */
final class HostNetworkAccess implements NetworkAccess {

    private final Supplier<ConnectorPolicy> policy;

    HostNetworkAccess(Supplier<ConnectorPolicy> policy) {
        this.policy = policy;
    }

    @Override
    public List<InetAddress> approve(String host, int port) {
        if (host == null || host.isBlank() || port < 1 || port > 65535) throw new SecurityException("Invalid host or port");
        String name = host.strip();
        if (name.contains("/") || name.contains("@") || name.contains("?") || name.contains("#")) {
            throw new SecurityException("Invalid host");
        }
        try {
            String literal = name.contains(":") && !name.startsWith("[") ? "[" + name + "]" : name;
            ConnectorPolicy rules = policy.get();
            rules.approveRequest(URI.create("https://" + literal + ":" + port));
            return List.of(rules.resolve(literal));
        } catch (ConnectorException | IllegalArgumentException e) {
            throw new SecurityException(e.getMessage(), e);
        }
    }

    @Override
    public void approveUrl(String url) {
        try {
            ConnectorPolicy rules = policy.get();
            URI uri = rules.approveRequest(URI.create(url == null ? "" : url.strip()));
            rules.checkResolved(uri);
        } catch (ConnectorException | IllegalArgumentException e) {
            throw new SecurityException(e.getMessage(), e);
        }
    }
}
