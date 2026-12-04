package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.ConnectorException;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;

import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Where connectors and workflow HTTP nodes may go - the installation's egress policy, set by the operator
 * ({@code app.connectors.policy-json}), never in the platform UI. Default: public https targets; private
 * networks only when allowed or listed; loopback only with the test flag; link-local and metadata never.
 */
public final class ConnectorPolicy {

    private static final Logger log = LoggerFactory.getLogger(ConnectorPolicy.class);
    private static final Set<String> METADATA_HOSTS = Set.of("metadata", "metadata.google.internal", "instance-data");

    /** Name lookup; replaceable in tests to simulate DNS answers. */
    @FunctionalInterface
    public interface Resolver {
        InetAddress[] resolve(String host) throws UnknownHostException;
    }

    /** What the admin page shows: the rules, so a refusal is understandable. */
    public record View(boolean allowExternal, boolean allowHttpExternal, List<String> allowedHosts,
                       List<String> deniedHosts, List<String> internalHosts, boolean allowPrivateNetworks) {}

    private final boolean allowExternal;
    private final boolean allowHttpExternal;
    private final boolean allowPrivate;
    private final List<String> allowedHosts;
    private final List<String> deniedHosts;
    private final List<String> internalHosts;
    private final boolean loopback;
    private final Resolver resolver;

    public ConnectorPolicy(boolean allowExternal, boolean allowHttpExternal, List<String> allowedHosts,
                           List<String> deniedHosts, List<String> internalHosts, boolean loopback) {
        this(allowExternal, allowHttpExternal, !allowExternal, allowedHosts, deniedHosts, internalHosts, loopback,
                InetAddress::getAllByName);
    }

    ConnectorPolicy(boolean allowExternal, boolean allowHttpExternal, boolean allowPrivate, List<String> allowedHosts,
                    List<String> deniedHosts, List<String> internalHosts, boolean loopback, Resolver resolver) {
        this.allowExternal = allowExternal;
        this.allowHttpExternal = allowHttpExternal;
        this.allowPrivate = allowPrivate;
        this.allowedHosts = lower(allowedHosts);
        this.deniedHosts = lower(deniedHosts);
        this.internalHosts = lower(internalHosts);
        this.loopback = loopback;
        this.resolver = resolver;
    }

    /** A generic installation: public https hosts; private networks only when listed. */
    public static ConnectorPolicy open(boolean loopback) {
        return new ConnectorPolicy(true, false, List.of(), List.of(), List.of(), loopback);
    }

    /** Reads the operator's JSON. Empty = {@link #open}; allowPrivateNetworks defaults to !allowExternal. */
    public static ConnectorPolicy parse(String json, boolean loopback) {
        if (json == null || json.isBlank()) return open(loopback);
        try {
            JsonNode n = new ObjectMapper().readTree(json);
            boolean external = n.path("allowExternal").asBoolean(true);
            return new ConnectorPolicy(external, n.path("allowHttpExternal").asBoolean(false),
                    n.path("allowPrivateNetworks").asBoolean(!external), list(n.path("allowedHosts")),
                    list(n.path("deniedHosts")), list(n.path("internalHosts")), loopback, InetAddress::getAllByName);
        } catch (Exception e) {
            log.error("Connector policy is not valid JSON - connectors are limited to cluster-internal hosts");
            return new ConnectorPolicy(false, false, List.of(), List.of(), List.of(), loopback);
        }
    }

    /** The same rules with another name lookup (tests). */
    public ConnectorPolicy withResolver(Resolver other) {
        return new ConnectorPolicy(allowExternal, allowHttpExternal, allowPrivate, allowedHosts, deniedHosts,
                internalHosts, loopback, other);
    }

    /** The same rules with private networks open (operator-configured targets); metadata stays closed. */
    public ConnectorPolicy withPrivateNetworks() {
        return new ConnectorPolicy(allowExternal, allowHttpExternal, true, allowedHosts, deniedHosts,
                internalHosts, loopback, resolver);
    }

    public View view() {
        return new View(allowExternal, allowHttpExternal, allowedHosts, deniedHosts, internalHosts, allowPrivate);
    }

    public boolean loopback() {
        return loopback;
    }

    /**
     * Checks a base URL and returns it as URI. No user info, query, fragment or "..";
     * https anywhere the policy allows, plain http only inside the cluster (or where the
     * operator explicitly allowed it).
     */
    public URI approve(String value) {
        URI uri;
        try {
            uri = URI.create(value == null ? "" : value.trim());
        } catch (Exception e) {
            throw denied("The address is not a valid URL");
        }
        if (uri.getRawQuery() != null || uri.getRawFragment() != null
                || (uri.getRawPath() != null && uri.getRawPath().contains(".."))) {
            throw denied("The address must be scheme://host[:port][/path] without user, query or fragment");
        }
        return approveRequest(uri);
    }

    /** Checks the full address of one request (query allowed): scheme, host and the policy's host rules. */
    public URI approveRequest(URI uri) {
        String host = uri.getHost();
        if (host == null || uri.getUserInfo() != null) {
            throw denied("The address must be scheme://host[:port][/path] without user, query or fragment");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("https") && !scheme.equals("http")) throw denied("Only http and https are allowed");
        host = host.toLowerCase(Locale.ROOT);
        if (host.equals("localhost") || host.endsWith(".localhost")) {
            if (!loopback) throw denied("Loopback addresses are for tests only");
            return uri;
        }
        if (METADATA_HOSTS.contains(host)) throw denied("Link-local and metadata addresses are never reachable");
        InetAddress literal = NetworkAddresses.literal(host);
        if (literal != null) check(host, literal);
        if (literal != null && NetworkAddresses.classify(literal) == NetworkAddresses.Kind.LOOPBACK) return uri;
        if (matches(host, deniedHosts)) throw denied("The host is excluded by the installation policy");
        boolean internal = internal(host);
        if (internal && !privateAllowed(host)) {
            throw denied("Private network targets must be allowed by the installation policy");
        }
        if (!internal) {
            if (!allowExternal) throw denied("This installation only allows cluster-internal hosts");
            if (scheme.equals("http") && !allowHttpExternal) throw denied("Plain http only for cluster-internal hosts");
        }
        if (!allowedHosts.isEmpty() && !matches(host, allowedHosts)) throw denied("The host is not on the installation's allow list");
        return uri;
    }

    /**
     * Resolves a name ONCE and checks every address; the caller connects to exactly these addresses,
     * so a DNS answer that changes between check and connect (rebinding) cannot reach another target.
     */
    public InetAddress[] resolve(String host) {
        String h = host.startsWith("[") && host.endsWith("]") ? host.substring(1, host.length() - 1) : host;
        h = h.toLowerCase(Locale.ROOT);
        InetAddress[] addresses;
        try {
            addresses = resolver.resolve(h);
        } catch (Exception e) {
            throw new ConnectorException(HttpStatus.SERVICE_UNAVAILABLE.value(), "unavailable", "The target cannot be reached");
        }
        if (addresses == null || addresses.length == 0) {
            throw new ConnectorException(HttpStatus.SERVICE_UNAVAILABLE.value(), "unavailable", "The target cannot be reached");
        }
        for (var a : addresses) check(h, a);
        return addresses;
    }

    /** Before a call: what the name resolves to now must pass the address rules. */
    public void checkResolved(URI uri) {
        resolve(uri.getHost());
    }

    private void check(String host, InetAddress a) {
        switch (NetworkAddresses.classify(a)) {
            case LOOPBACK -> {
                if (!loopback) throw denied("The target resolves to a loopback address");
            }
            case BLOCKED -> throw denied("The target resolves to a link-local, metadata or reserved address");
            case PRIVATE -> {
                if (!privateAllowed(host)) throw denied("The target resolves to a private network address");
            }
            case PUBLIC -> {
                if (!allowExternal) throw denied("The target resolves to a public address");
            }
        }
    }

    /** Private targets: allowed installation-wide, or the host is listed as internal or allowed. */
    private boolean privateAllowed(String host) {
        return allowPrivate || matches(host, internalHosts) || matches(host, allowedHosts);
    }

    boolean internal(String host) {
        if (matches(host, internalHosts)) return true;
        if (host.endsWith(".svc") || host.endsWith(".svc.cluster.local")) return true;
        InetAddress literal = NetworkAddresses.literal(host);
        if (literal != null) return NetworkAddresses.classify(literal) == NetworkAddresses.Kind.PRIVATE;
        return !host.contains(".") && !host.contains(":");
    }

    static boolean matches(String host, List<String> patterns) {
        for (var p : patterns) {
            if (p.startsWith("*.") ? host.endsWith(p.substring(1)) : host.equals(p)) return true;
        }
        return false;
    }

    /** RFC 1918, carrier-grade NAT, benchmarking and IPv6 unique-local addresses. */
    static boolean privateAddress(InetAddress a) {
        return NetworkAddresses.classify(a) == NetworkAddresses.Kind.PRIVATE;
    }

    private static ConnectorException denied(String message) {
        return new ConnectorException(HttpStatus.FORBIDDEN.value(), "policyDenied", message);
    }

    private static List<String> list(JsonNode n) {
        var out = new ArrayList<String>();
        if (n.isArray()) n.forEach(v -> { if (v.isTextual() && !v.asText().isBlank()) out.add(v.asText().trim()); });
        return out;
    }

    private static List<String> lower(List<String> values) {
        return values == null ? List.of() : values.stream().map(v -> v.toLowerCase(Locale.ROOT)).toList();
    }
}
