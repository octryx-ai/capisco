package ai.octryx.capisco.connector;

import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.connector.ConnectorRegistry.Bound;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.Connector;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorOperation;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;

import java.net.URI;
import java.util.*;
import java.util.regex.Pattern;

/** Resolves deployment and platform targets into bound operations, and checks their configuration. */
final class ConnectorTargets {

    private static final Logger log = LoggerFactory.getLogger(ConnectorTargets.class);
    static final Pattern REF = Pattern.compile("[a-z][a-z0-9-]{0,62}");
    static final Pattern ROLE = Pattern.compile("[A-Z][A-Z0-9_]{0,63}");

    /** Everything published at one point in time. */
    record Snapshot(Map<String, Bound> operations, Map<String, Bound> aliases, List<TargetView> targets) {}

    private final Map<String, Connector> connectors;
    private final List<TargetConfig> deploymentTargets;
    private final Map<String, CredentialConfig> credentials;
    private final ConnectorPolicy policy;
    /** Deployment targets come from the operator's own configuration, so private networks are open to them. */
    private final ConnectorPolicy operatorPolicy;
    private final ConnectorHttp http;
    private final ConnectorDefinitionStore store;
    private final ConnectorServiceConnections connections;

    ConnectorTargets(Map<String, Connector> connectors, List<TargetConfig> deploymentTargets,
                     Map<String, CredentialConfig> credentials, ConnectorPolicy policy, ConnectorHttp http,
                     ConnectorDefinitionStore store, ConnectorServiceConnections connections) {
        this.connectors = connectors;
        this.deploymentTargets = deploymentTargets;
        this.credentials = credentials;
        this.policy = policy;
        this.operatorPolicy = policy.withPrivateNetworks();
        this.http = http;
        this.store = store;
        this.connections = connections;
    }

    Snapshot build() {
        var operations = new TreeMap<String, Bound>();
        var views = new ArrayList<TargetView>();
        var aliasCandidates = new HashMap<String, List<Bound>>();
        var refs = new HashSet<String>();
        for (var t : deploymentTargets) {
            String problem = null;
            try {
                var bound = bindDeployment(t, refs);
                for (var b : bound) {
                    aliasCandidates.computeIfAbsent("connector." + t.connector() + "." + b.operation().id(), k -> new ArrayList<>()).add(b);
                }
                bound.forEach(b -> operations.put(b.id(), b));
            } catch (ConnectorException e) {
                problem = e.getMessage();
                log.error("Connector target {} left out: {}", t.targetRef(), problem);
            }
            var cred = t.credentialRef() == null ? null : credentials.get(t.credentialRef());
            views.add(new TargetView(t.targetRef(), t.connector(), orRef(t.label(), t.targetRef()),
                    t.environment(), cred == null ? AuthMode.NONE : cred.authMode(), orAdmin(t.readRoles()), orAdmin(t.writeRoles()),
                    problem, Source.DEPLOYMENT, null, true));
        }
        if (store != null) {
            for (var d : definitions()) {
                views.add(bindPlatform(d, refs, operations));
            }
        }
        var aliases = new TreeMap<String, Bound>();
        aliasCandidates.forEach((alias, list) -> {
            if (list.size() == 1 && !operations.containsKey(alias)) aliases.put(alias, list.getFirst());
        });
        return new Snapshot(Map.copyOf(operations), Map.copyOf(aliases), List.copyOf(views));
    }

    private List<Bound> bindDeployment(TargetConfig t, Set<String> refs) {
        if (t.targetRef() == null || !REF.matcher(t.targetRef()).matches() || connectors.containsKey(t.targetRef())
                || !refs.add(t.targetRef())) {
            throw ConnectorException.misconfigured("Invalid or duplicate targetRef");
        }
        var connector = connector(t.connector());
        if (t.environment() == null || t.environment().isBlank()) throw ConnectorException.misconfigured("Environment required");
        roles(t.readRoles());
        roles(t.writeRoles());
        URI base = operatorPolicy.approve(t.baseUrl());
        CredentialConfig credential = credential(t.credentialRef());
        var mode = credential == null ? AuthMode.NONE : credential.authMode();
        if (!connector.authModes().contains(mode)) throw ConnectorException.misconfigured("Auth mode not supported by connector");
        return bind(connector, new ResolvedTarget(t, base, credential, http, null, operatorPolicy, Source.DEPLOYMENT));
    }

    private List<Definition> definitions() {
        try {
            return store.all();
        } catch (RuntimeException e) {
            log.error("Registered connectors could not be read: {}", e.getMessage());
            return List.of();
        }
    }

    private TargetView bindPlatform(Definition d, Set<String> refs, Map<String, Bound> operations) {
        String problem = null;
        AuthMode mode = AuthMode.NONE;
        try {
            if (!refs.add(d.targetRef())) throw ConnectorException.misconfigured("targetRef is already used by the deployment");
            var target = target(d);
            mode = target.authMode();
            if (d.active()) {
                var connection = target.service();
                if (connection != null && connections != null && connections.find(d.serviceConnection()).map(c -> !c.active()).orElse(false)) {
                    throw ConnectorException.misconfigured("The service connection is inactive");
                }
                bind(connector(d.connector()), target).forEach(b -> operations.put(b.id(), b));
            }
        } catch (ConnectorException e) {
            problem = e.getMessage();
            log.warn("Registered connector {} not usable: {}", d.targetRef(), problem);
        }
        return new TargetView(d.targetRef(), d.connector(), orRef(d.label(), d.targetRef()),
                "PLATFORM", mode, orAdmin(d.readRoles()), orAdmin(d.writeRoles()), problem, Source.PLATFORM,
                d.serviceConnection(), d.active());
    }

    List<ConnectorOperation> verify(Definition d) {
        if (d.targetRef() == null || !REF.matcher(d.targetRef()).matches() || connectors.containsKey(d.targetRef())) {
            throw bad("invalidRef", "The name must be lowercase letters, digits and dashes and must not be a connector type");
        }
        if (deploymentTargets.stream().anyMatch(t -> d.targetRef().equals(t.targetRef()))) {
            throw bad("refTaken", "The name is already used by a connector from the deployment");
        }
        var target = target(d);
        List<ConnectorOperation> ops;
        try {
            ops = connector(d.connector()).operations(target);
        } catch (ConnectorException e) {
            throw "misconfigured".equals(e.code()) ? bad("invalidOperations", e.getMessage()) : e;
        }
        var ids = new HashSet<String>();
        for (var op : ops) {
            if (!REF.matcher(op.id()).matches() || !ids.add(op.id())) throw bad("invalidOperations", "Invalid or duplicate operation id " + op.id());
        }
        return ops;
    }

    private ResolvedTarget target(Definition d) {
        var connector = connector(d.connector());
        try {
            roles(d.readRoles());
            roles(d.writeRoles());
        } catch (ConnectorException e) {
            throw bad("invalidRoles", e.getMessage());
        }
        if (connections == null) throw bad("serviceConnectionMissing", "No service connections available");
        var c = connections.find(d.serviceConnection())
                .orElseThrow(() -> bad("serviceConnectionMissing", "The service connection does not exist"));
        URI base = policy.approve(c.baseUrl());
        if (!connector.authModes().contains(c.mode())) throw bad("authModeUnsupported", "The connector does not support this login");
        var config = new TargetConfig(d.targetRef(), d.connector(), d.label(), "PLATFORM", c.baseUrl(), null,
                d.readRoles(), d.writeRoles(), d.operations() == null ? List.of() : d.operations());
        var service = new ServiceAuth(c.name(), c.mode(), c.headerName(), c.username(), c.secret(), c.timeoutMs());
        return new ResolvedTarget(config, base, null, http, service, policy, Source.PLATFORM);
    }

    byte[] fetch(String serviceConnection, String path) {
        if (path == null || !path.startsWith("/") || path.contains("..") || path.contains("#") || path.length() > 500) {
            throw bad("invalidPath", "The path must start with / and stay below the service address");
        }
        if (connections == null) throw bad("serviceConnectionMissing", "No service connections available");
        var c = connections.find(serviceConnection)
                .orElseThrow(() -> bad("serviceConnectionMissing", "The service connection does not exist"));
        URI base = policy.approve(c.baseUrl());
        var config = new TargetConfig("openapi-import", "rest", "", "PLATFORM", c.baseUrl(), null,
                List.of(), List.of(), List.of());
        var service = new ServiceAuth(c.name(), c.mode(), c.headerName(), c.username(), c.secret(), c.timeoutMs());
        var response = http.send(new ResolvedTarget(config, base, null, http, service, policy, Source.PLATFORM), "GET", path, null);
        if (response.status() < 200 || response.status() > 299) {
            throw new ConnectorException(HttpStatus.BAD_GATEWAY.value(), "upstreamStatus", "The service answered " + response.status());
        }
        return response.body();
    }

    private Connector connector(String id) {
        var connector = id == null ? null : connectors.get(id);
        if (connector == null) throw bad("unknownConnector", "Unknown connector type " + id);
        return connector;
    }

    private static List<Bound> bind(Connector connector, ResolvedTarget target) {
        var bound = new ArrayList<Bound>();
        var ids = new HashSet<String>();
        for (var op : connector.operations(target)) {
            if (!REF.matcher(op.id()).matches() || !ids.add(op.id())) throw ConnectorException.misconfigured("Invalid or duplicate operation id " + op.id());
            bound.add(new Bound("connector." + target.targetRef() + "." + op.id(), target, op, connector));
        }
        return bound;
    }

    private CredentialConfig credential(String ref) {
        if (ref == null || "NONE".equals(ref)) return null;
        var c = credentials.get(ref);
        if (c == null || c.authMode() == null) throw ConnectorException.misconfigured("Credential reference missing");
        switch (c.authMode()) {
            case NONE -> { return null; }
            case BEARER_FILE -> need(c.tokenFile());
            case BASIC_FILES -> { need(c.usernameFile()); need(c.passwordFile()); }
            case HEADER_FILE -> {
                need(c.headerFile());
                if (!ConnectorHttp.validHeaderName(c.headerName())) throw ConnectorException.misconfigured("Header name not allowed");
            }
            default -> throw ConnectorException.misconfigured("Deployment targets use secret files");
        }
        return c;
    }

    private static void need(String file) {
        if (file == null || !file.startsWith("/")) throw ConnectorException.misconfigured("Credential file path required");
    }

    static void roles(List<String> roles) {
        if (roles == null) return;
        for (var r : roles) if (r == null || !ROLE.matcher(r).matches()) throw ConnectorException.misconfigured("Invalid role " + r);
    }

    static List<String> orAdmin(List<String> roles) {
        return roles == null || roles.isEmpty() ? List.of("ADMIN") : roles;
    }

    static ConnectorException bad(String code, String message) {
        return new ConnectorException(HttpStatus.BAD_REQUEST.value(), code, message);
    }

    static String orRef(String label, String targetRef) {
        return label == null || label.isBlank() ? targetRef : label;
    }
}
