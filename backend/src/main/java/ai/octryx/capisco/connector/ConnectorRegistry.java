package ai.octryx.capisco.connector;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.action.PageAction;
import ai.octryx.capisco.appbuilder.action.PageActionSource;
import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageDataProviderSource;
import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.appbuilder.provider.PageProviderService;
import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.i18n.LabelTexts;
import ai.octryx.capisco.moduleapi.connector.Connector;
import ai.octryx.capisco.moduleapi.connector.ConnectorCall;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorOperation;
import ai.octryx.capisco.moduleapi.connector.ConnectorRows;
import ai.octryx.capisco.moduleapi.connector.OperationKind;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Every connector target - registered in the platform (database) or given by the deployment -
 * published as operations {@code connector.<targetRef>.<operation>}: READ as Builder data provider,
 * WRITE as page action, both also for the workflow node. A target with a problem (unknown service
 * connection, address outside the installation policy, invalid operation ...) is left out and
 * listed with its problem in the ADMIN catalogue instead of stopping Capisco.
 */
@Service
public class ConnectorRegistry implements PageDataProviderSource, PageActionSource {

    private static final Logger log = LoggerFactory.getLogger(ConnectorRegistry.class);
    static final Pattern CONNECTOR_ID = Pattern.compile("[a-z][a-z0-9]{0,30}");
    static final long RECHECK_MS = 5000;
    private volatile long recheckMs = RECHECK_MS;

    /** One operation on one target, under its public id. */
    public record Bound(String id, ResolvedTarget target, ConnectorOperation operation, Connector connector) {}

    private final Map<String, Connector> connectors = new TreeMap<>();
    private final ConnectorPolicy policy;
    private final ConnectorHttp http;
    private final ConnectorAudit audit;
    private final ConnectorDefinitionStore store;
    private final ConnectorServiceConnections connections;
    private final ConnectorTargets targets;

    private LabelTexts texts = LabelTexts.AS_WRITTEN;
    private volatile ConnectorReadAudit readAudit = ConnectorReadAudit.off();
    private volatile ConnectorTargets.Snapshot snapshot;
    private volatile String fingerprint;
    private volatile long checkedAt;

    @Autowired
    public ConnectorRegistry(List<Connector> connectors, ModuleConnectors modules,
                             @Value("${app.connectors.targets-json:[]}") String targetsJson,
                             @Value("${app.connectors.credentials-json:[]}") String credentialsJson,
                             @Value("${app.connectors.policy-json:}") String policyJson,
                             @Value("${app.connectors.test-loopback-enabled:false}") boolean loopback,
                             @Value("${app.connectors.timeout-ms:10000}") long timeoutMs,
                             @Value("${app.connectors.max-response-bytes:2097152}") int maxResponseBytes,
                             @Value("${app.connectors.read-audit:sampled}") String readAuditMode,
                             @Value("${app.connectors.read-audit-interval-seconds:300}") long readAuditSeconds,
                             ai.octryx.capisco.audit.service.AuditTrailService trail,
                             ConnectorDefinitionStore store, ConnectorServiceConnections connections) {
        this(withModules(connectors, modules), parse(targetsJson, new TypeReference<List<TargetConfig>>() {}),
                parse(credentialsJson, new TypeReference<List<CredentialConfig>>() {}), ConnectorPolicy.parse(policyJson, loopback),
                new ConnectorHttp(Duration.ofMillis(Math.min(timeoutMs, 5000)), Duration.ofMillis(timeoutMs), maxResponseBytes),
                (action, id, details) -> trail.record(action, "CONNECTOR_OPERATION", id, details), store, connections);
        this.readAudit = ConnectorReadAudit.of(readAuditMode, readAuditSeconds);
    }

    /** Which READs are audited; tests and the simpler constructors start with none. */
    void readAudit(ConnectorReadAudit readAudit) {
        this.readAudit = readAudit;
    }

    /** Deployment targets only, open policy (tests and the original, simpler shape). */
    public ConnectorRegistry(List<Connector> connectors, List<TargetConfig> targets, List<CredentialConfig> credentials,
                             boolean loopback, ConnectorHttp http, ConnectorAudit audit) {
        this(connectors, targets, credentials, ConnectorPolicy.open(loopback), http, audit, null, null);
    }

    public ConnectorRegistry(List<Connector> connectors, List<TargetConfig> targets, List<CredentialConfig> credentials,
                             ConnectorPolicy policy, ConnectorHttp http, ConnectorAudit audit,
                             ConnectorDefinitionStore store, ConnectorServiceConnections connections) {
        for (var c : connectors) {
            if (!CONNECTOR_ID.matcher(c.id()).matches() || this.connectors.putIfAbsent(c.id(), c) != null) {
                throw new IllegalStateException("Invalid or duplicate connector id " + c.id());
            }
        }
        var credentialsByRef = new HashMap<String, CredentialConfig>();
        for (var c : credentials) {
            if (c != null && c.credentialRef() != null) credentialsByRef.putIfAbsent(c.credentialRef(), c);
        }
        var deploymentTargets = targets == null ? List.<TargetConfig>of() : List.copyOf(targets.stream().filter(Objects::nonNull).toList());
        this.policy = policy;
        this.http = http;
        this.audit = audit;
        this.store = store;
        this.connections = connections;
        this.targets = new ConnectorTargets(this.connectors, deploymentTargets, credentialsByRef, policy, http, store, connections);
        this.snapshot = this.targets.build();
    }

    /** The core's connector beans first, then every module connector whose id is valid and still free. */
    public static List<Connector> withModules(List<Connector> beans, ModuleConnectors modules) {
        var out = new ArrayList<Connector>(beans == null ? List.of() : beans);
        var ids = new HashSet<String>();
        out.forEach(c -> ids.add(c.id()));
        if (modules != null) {
            for (var c : modules.connectors()) {
                String id;
                try {
                    id = c.id();
                } catch (RuntimeException | LinkageError e) {
                    log.error("A connector type from a module left out: its id cannot be read ({})", e.toString());
                    continue;
                }
                if (id == null || !CONNECTOR_ID.matcher(id).matches() || !ids.add(id)) {
                    log.error("Connector type '{}' from a module left out: invalid or already taken id", id);
                    continue;
                }
                out.add(c);
            }
        }
        return out;
    }

    /** Labels are English text or i18n keys; this shows them in the reader's language. */
    @Autowired(required = false)
    public void setLabelTexts(LabelTexts texts) {
        this.texts = texts == null ? LabelTexts.AS_WRITTEN : texts;
    }

    // ---- reload ----

    /** How often a change made elsewhere (another pod) is looked for; tests shorten it. */
    void recheckMs(long ms) {
        this.recheckMs = ms;
    }

    /** After a save in the platform: the next access rebuilds. */
    public void invalidate() {
        checkedAt = 0;
        fingerprint = null;
    }

    private ConnectorTargets.Snapshot current() {
        if (store == null) return snapshot;
        long now = System.currentTimeMillis();
        if (now - checkedAt < recheckMs && fingerprint != null) return snapshot;
        synchronized (this) {
            if (System.currentTimeMillis() - checkedAt < recheckMs && fingerprint != null) return snapshot;
            String fp;
            try {
                fp = store.fingerprint() + "|" + (connections == null ? "" : connections.fingerprint());
            } catch (RuntimeException e) {
                log.warn("Connector registry could not check for changes: {}", e.getMessage());
                checkedAt = System.currentTimeMillis();
                return snapshot;
            }
            if (!fp.equals(fingerprint)) {
                snapshot = targets.build();
                fingerprint = fp;
            }
            checkedAt = System.currentTimeMillis();
            return snapshot;
        }
    }

    /** Checks a platform registration like the registry does on load; throws a code the admin page translates. */
    public List<ConnectorOperation> verify(Definition d) {
        return targets.verify(d);
    }

    /** Loads a document (e.g. an OpenAPI spec) from a registered service connection, GET only, below its address. */
    public byte[] fetch(String serviceConnection, String path) {
        return targets.fetch(serviceConnection, path);
    }

    // ---- surfaces ----

    @Override
    public List<PageDataProvider> providers() {
        return current().operations().values().stream().filter(b -> b.operation().kind() == OperationKind.READ)
                .<PageDataProvider>map(b -> new ConnectorSurfaces.ProviderSurface(this, b.id(), b)).toList();
    }

    @Override
    public Optional<PageDataProvider> provider(String id) {
        return lookup(id).filter(b -> b.operation().kind() == OperationKind.READ).map(b -> new ConnectorSurfaces.ProviderSurface(this, id, b));
    }

    @Override
    public List<PageAction> actions() {
        return current().operations().values().stream().filter(b -> b.operation().kind() == OperationKind.WRITE)
                .<PageAction>map(b -> new ConnectorSurfaces.ActionSurface(this, b.id(), b)).toList();
    }

    @Override
    public Optional<PageAction> action(String id) {
        return lookup(id).filter(b -> b.operation().kind() == OperationKind.WRITE).map(b -> new ConnectorSurfaces.ActionSurface(this, id, b));
    }

    /** By public id, or by the old id of a deployment target. */
    public Optional<Bound> operation(String id) {
        return lookup(id);
    }

    private Optional<Bound> lookup(String id) {
        if (id == null) return Optional.empty();
        var s = current();
        var b = s.operations().get(id);
        return Optional.ofNullable(b != null ? b : s.aliases().get(id));
    }

    /**
     * A READ for a scheduled server component of the host (e.g. the monitoring alert poller): no user, no role check,
     * and the call is marked as the host's ({@link ConnectorCall#host()}), so a connector that limits what a user
     * sees reads unrestricted. Never exposed to a request.
     */
    public ConnectorRows readAsHost(String targetRef, String operation, Map<String, String> params, int limit) {
        var b = require("connector." + targetRef + "." + operation, OperationKind.READ);
        return b.operation().read(new ConnectorCall(b.target(), params == null ? Map.of() : params, limit, true));
    }

    public ConnectorPolicy policy() {
        return policy;
    }

    /** The shared outbound HTTP client (policy, no redirects, limits); workflow HTTP nodes use it too. */
    public ConnectorHttp http() {
        return http;
    }

    public Set<String> connectorIds() {
        return Collections.unmodifiableSet(connectors.keySet());
    }

    public Catalogue catalogue() {
        return ConnectorSurfaces.catalogue(connectors.values(), current(), texts, policy);
    }

    /** Runs a READ for the current user (rights checked), audited as configured. */
    public ConnectorRows read(String id, Map<String, String> params, int limit) {
        return read(id, params, limit, "read");
    }

    /**
     * The telemetry reader of a registered target whose connector is a {@link
     * ai.octryx.capisco.moduleapi.telemetry.TelemetryConnector}, after the target's read-role check; empty when there is
     * no such target. Reads are audited like a connector read ({@code via=telemetry}).
     */
    public Optional<ai.octryx.capisco.moduleapi.telemetry.TelemetryReader> telemetry(String targetRef) {
        if (targetRef == null || targetRef.isBlank()) return Optional.empty();
        var found = current().operations().values().stream()
                .filter(b -> targetRef.equals(b.target().targetRef()))
                .filter(b -> ModuleConnectors.unwrap(b.connector()) instanceof ai.octryx.capisco.moduleapi.telemetry.TelemetryConnector)
                .findFirst();
        if (found.isEmpty()) return Optional.empty();
        Bound b = found.get();
        requireRole(b.target().config().readRoles(), "denied");
        auditRead(b, Map.of(), "telemetry", null);
        var source = (ai.octryx.capisco.moduleapi.telemetry.TelemetryConnector) ModuleConnectors.unwrap(b.connector());
        return Optional.of(source.telemetry(b.target()));
    }

    /** As above; {@code via} names the caller in the audit trail (page, workflow). */
    public ConnectorRows read(String id, Map<String, String> params, int limit, String via) {
        var b = require(id, OperationKind.READ);
        requireRole(b.target().config().readRoles(), "denied");
        try {
            var rows = b.operation().read(new ConnectorCall(b.target(), params, limit, false, callerName()));
            auditRead(b, params, via, null);
            return rows;
        } catch (RuntimeException e) {
            auditRead(b, params, via, e);
            throw e;
        }
    }

    /** The signed-in user a call acts for (a workflow run sets its user), or null when there is none. */
    static String callerName() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) return null;
        String name = auth.getName();
        return name == null || name.isBlank() ? null : name;
    }

    private void auditRead(Bound b, Map<String, String> params, String via, RuntimeException failure) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        long calls = readAudit.admit(b.id(), auth == null ? "" : auth.getName(), failure != null);
        if (calls == 0) return;
        String details = "target=" + b.target().targetRef() + " via=" + via + " params=" + new TreeSet<>(params.keySet())
                + (calls > 1 ? " calls=" + calls : "");
        if (failure == null) audit.record("CONNECTOR_READ", b.id(), details);
        else audit.record("CONNECTOR_READ_FAILED", b.id(), details + " error="
                + (failure instanceof ConnectorException ce ? ce.code() : "failed"));
    }

    /**
     * A READ for a trusted server component (e.g. a model-operation adapter reading the consumer's
     * applied state): no user role check - the caller is code, not a page. Never exposed to a request.
     */
    public ConnectorRows readTrusted(String id, Map<String, String> params, int limit) {
        var b = require(id, OperationKind.READ);
        return b.operation().read(new ConnectorCall(b.target(), params == null ? Map.of() : params, limit));
    }

    /** The admin page's "Test": a READ with sample parameters, audited, first rows only. */
    public TestResult test(String id, Map<String, Object> raw, int limit) {
        var b = require(id, OperationKind.READ);
        var params = validate(id, raw);
        String details = "target=" + b.target().targetRef() + " via=admin-test params=" + new TreeSet<>(params.keySet());
        try {
            var rows = b.operation().read(new ConnectorCall(b.target(), params, limit, false, callerName()));
            audit.record("CONNECTOR_TEST", b.id(), details);
            return new TestResult(b.id(), b.operation().columns().stream().map(c -> c.name()).toList(),
                    rows.rows(), rows.hasMore());
        } catch (RuntimeException e) {
            audit.record("CONNECTOR_TEST_FAILED", b.id(), details + " error=" + (e instanceof ConnectorException ce ? ce.code() : "failed"));
            throw e;
        }
    }

    /** Runs a WRITE: rights checked, audited (success and failure), parameter names only in the trail. */
    public Map<String, Object> write(String id, Map<String, String> params, String via) {
        var b = require(id, OperationKind.WRITE);
        requireRole(b.target().config().writeRoles(), "denied");
        String details = "target=" + b.target().targetRef() + " via=" + via + " params=" + new TreeSet<>(params.keySet());
        try {
            var result = b.operation().write(new ConnectorCall(b.target(), params, 1, false, callerName()));
            audit.record("CONNECTOR_WRITE", b.id(), details);
            return result;
        } catch (RuntimeException e) {
            audit.record("CONNECTOR_WRITE_FAILED", b.id(), details + " error=" + (e instanceof ConnectorException ce ? ce.code() : "failed"));
            throw e;
        }
    }

    /** Validated parameters of an operation (declared names, required, length, options). */
    public Map<String, String> validate(String id, Map<String, Object> raw) {
        var b = lookup(id).orElseThrow(() -> new ConnectorException(HttpStatus.NOT_FOUND.value(), "unknown", "Unknown connector operation"));
        try {
            return PageProviderService.validate(ConnectorSurfaces.params(b.operation()), raw);
        } catch (PageProviderException e) {
            throw new ConnectorException(HttpStatus.BAD_REQUEST.value(), "invalidParams", e.getMessage());
        }
    }

    private Bound require(String id, OperationKind kind) {
        var b = lookup(id).orElse(null);
        if (b == null || b.operation().kind() != kind) throw new ConnectorException(HttpStatus.NOT_FOUND.value(), "unknown", "Unknown connector operation");
        return b;
    }

    static void requireRole(List<String> allowed, String code) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            throw new ConnectorException(HttpStatus.FORBIDDEN.value(), code, "Not signed in");
        }
        // Role names are compared without case: an identity provider may hand roles over upper-case (REVIEWER),
        // the platform writes them as named (Reviewer); a connector's roles are written upper-case.
        var held = auth.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                .map(a -> a.toUpperCase(java.util.Locale.ROOT)).toList();
        if (held.contains("ROLE_ADMIN")) return;
        for (var role : ConnectorTargets.orAdmin(allowed)) {
            if (held.contains("ROLE_" + role.toUpperCase(java.util.Locale.ROOT))) return;
        }
        throw new ConnectorException(HttpStatus.FORBIDDEN.value(), code, "No right for this connector operation");
    }

    private static <T> T parse(String json, TypeReference<T> type) {
        try {
            return new ObjectMapper().readValue(json == null || json.isBlank() ? "[]" : json, type);
        } catch (Exception e) {
            log.error("Connector configuration is not valid JSON - no deployment connector targets loaded");
            return new ObjectMapper().convertValue(List.of(), type);
        }
    }
}
