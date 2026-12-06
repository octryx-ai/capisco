package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.ontology.OntologyJson;
import ai.octryx.capisco.ontology.OntologyOwners;
import ai.octryx.capisco.ontology.OntologyScope;
import ai.octryx.capisco.ontology.OntologySourceSetting;
import ai.octryx.capisco.ontology.OntologySourceSettingRepository;
import ai.octryx.capisco.ontology.OntologyVersionService;
import ai.octryx.capisco.ontology.model.OntologyModel;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import ai.octryx.capisco.workspace.ownership.WorkspaceRuleViolation;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.concurrent.DelegatingSecurityContextRunnable;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Runs detection in the background, one run per ontology at a time across all instances, and merges the result into
 * the draft. Job state lives in {@link DetectionJobStore}; a cancel from any instance stops the next query and the
 * running one through the query monitor of the instance that runs it.
 */
@Service
public class DetectionJobs {

    public static final String ORIGIN = "ONTOLOGY_DETECTION";
    private static final Logger log = LoggerFactory.getLogger(DetectionJobs.class);
    private static final int MAX_NAME_CANDIDATES = 200;

    /** The jobs this instance runs; their lease is renewed until they end. */
    private final Map<String, DetectionJob> running = new ConcurrentHashMap<>();
    private final ExecutorService executor = Executors.newFixedThreadPool(2, r -> {
        Thread t = new Thread(r, "ontology-detection");
        t.setDaemon(true);
        return t;
    });
    private final ScheduledExecutorService leases = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "ontology-detection-lease");
        t.setDaemon(true);
        return t;
    });
    private final DetectionJobStore store;
    private final InstanceRole instance;
    private final int leaseSeconds;
    private final DataSourceRepository dataSources;
    private final OntologySourceSettingRepository settings;
    private final OntologyVersionService versions;
    private final OntologyOwners owners;
    private final WorkspaceOwnership ownership;
    private final SourceConnections connections;
    private final QueryMonitorService monitoring;
    private final JdbcTemplate applicationDatabase;

    public DetectionJobs(DataSourceRepository dataSources, OntologySourceSettingRepository settings,
                         OntologyVersionService versions, WorkspaceOwnership ownership, SourceConnections connections,
                         QueryMonitorService monitoring, JdbcTemplate applicationDatabase, DetectionJobStore store,
                         InstanceRole instance, @Value("${app.ontology.detection-lease-seconds:60}") int leaseSeconds) {
        this.dataSources = dataSources;
        this.settings = settings;
        this.versions = versions;
        this.owners = versions.owners();
        this.ownership = ownership;
        this.connections = connections;
        this.monitoring = monitoring;
        this.applicationDatabase = applicationDatabase;
        this.store = store;
        this.instance = instance;
        this.leaseSeconds = Math.max(3, leaseSeconds);
        long every = Math.max(1, this.leaseSeconds / 3);
        leases.scheduleWithFixedDelay(this::renewAll, every, every, TimeUnit.SECONDS);
    }

    public DetectionJob start(OntologyScope scope, Long dataSourceId) {
        owners.requireBuild(scope);
        String workspace = scope.key();
        DataSource source = dataSources.findById(dataSourceId)
                .orElseThrow(() -> new IllegalArgumentException("Data source " + dataSourceId + " not found."));
        if (!source.isDatabaseSource()) throw new IllegalArgumentException("Detection reads database sources only.");
        if (!usableIn(source, scope)) {
            throw new WorkspaceRuleViolation("foreignReference", "Data source \"" + source.getName()
                    + "\" is not assigned to workspace \"" + scope.name() + "\".");
        }
        DetectionJob job = new DetectionJob(workspace, source.getId(), source.getName(),
                SecurityContextHolder.getContext().getAuthentication().getName());
        store.insert(job, instance.id(), instance.name(), leaseEnd());
        running.put(job.getId(), job);
        executor.submit(new DelegatingSecurityContextRunnable(() -> run(job, source)));
        return job;
    }

    /** The job as this instance sees it while running it, else as the job table holds it. */
    public Optional<DetectionJob> job(String id) {
        DetectionJob local = running.get(id);
        return local != null ? Optional.of(local) : store.find(id);
    }

    /** Database sources an ontology of this scope may read: Global ones assigned to its workspace. */
    public boolean usableIn(DataSource source, OntologyScope scope) {
        return ownership.usableIn(OwnedKind.DATA_SOURCE, String.valueOf(source.getId()),
                WorkspaceOwnership.Owner.GLOBAL, scope.workspaceId());
    }

    public Optional<DetectionJob> latest(String workspace) {
        return store.latest(workspace).map(stored -> running.getOrDefault(stored.getId(), stored));
    }

    /**
     * Stops the run: no further query starts, and the one in flight is cancelled at the database. Recorded in the job
     * table, so the instance running it stops it at its next lease renewal when the request reached another one.
     */
    public boolean cancel(String id) {
        Optional<DetectionJob> job = job(id);
        if (job.isEmpty()) return false;
        owners.requireBuild(owners.scope(job.get().getWorkspace()));
        if (job.get().getState() != DetectionJob.State.RUNNING || !store.requestCancel(id)) return false;
        DetectionJob local = running.get(id);
        if (local != null) stopLocally(local);
        return true;
    }

    private void stopLocally(DetectionJob job) {
        job.requestCancel();
        monitoring.running().stream()
                .filter(r -> r.origin != null && ORIGIN.equals(r.origin.kind()) && originOf(job).equals(r.origin.detail()))
                .forEach(r -> monitoring.cancel(r.id));
    }

    /** Renews the lease of every job this instance runs, and stops those cancelled elsewhere or taken from it. */
    void renewAll() {
        for (DetectionJob job : running.values()) {
            try {
                DetectionJobStore.Renewal renewal = store.renew(job, instance.id(), leaseEnd());
                if ((!renewal.held() || renewal.cancelRequested()) && !job.isCancelRequested()) stopLocally(job);
            } catch (RuntimeException e) {
                log.warn("Lease of ontology detection {} not renewed: {}", job.getId(), e.getMessage());
            }
        }
    }

    private Instant leaseEnd() {
        return Instant.now().plusSeconds(leaseSeconds);
    }

    private void run(DetectionJob job, DataSource source) {
        QueryMonitorService.setOrigin(ORIGIN, originOf(job));
        try {
            SourceQueries queries = connections.open(source, job::isCancelRequested);
            job.phase("catalog", 0);
            beat(job);
            SchemaSnapshot snapshot = CatalogReader.forSource(source.getDriverClass(), source.getConnectionUrl())
                    .read(queries);
            snapshot = TechnicalTables.without(snapshot, capiscoTables());
            job.tables(snapshot.tables().size());
            OntologySourceSetting setting = settings.findByDataSourceId(source.getId()).orElseGet(OntologySourceSetting::new);
            ValueOverlap overlap = setting.isOverlapCheck() ? new ValueOverlap(queries, setting.getSampleSize()) : null;
            job.phase("suggestions", queries.queriesRun());
            beat(job);
            Set<String> hidden = new HashSet<>();
            if (source.getTenantColumn() != null && !source.getTenantColumn().isBlank()) hidden.add(source.getTenantColumn());
            if (source.getUserColumn() != null && !source.getUserColumn().isBlank()) hidden.add(source.getUserColumn());
            SuggestionBuilder builder = new SuggestionBuilder(source.getName(), overlap, MAX_NAME_CANDIDATES, hidden);
            OntologyModel detected = builder.withTaxonomies(new TaxonomyDetection(source.getName(), queries,
                    setting.isOverlapCheck() ? setting.getSampleSize() : 0, builder.hiddenColumns())).build(snapshot);
            if (job.isCancelRequested()) throw new CancellationException();
            job.phase("merge", queries.queriesRun());
            beat(job);
            OntologyScope scope = owners.scope(job.getWorkspace());
            OntologyModel existing = OntologyJson.read(versions.openDraft(scope).getModel());
            DetectionMerge.Result result = DetectionMerge.merge(existing, detected, source.getName());
            versions.saveDraft(scope, result.model());
            job.done(result, queries.queriesRun());
            end(job);
        } catch (CancellationException cancelled) {
            job.finish(DetectionJob.State.CANCELLED, "Cancelled; the draft was not changed.");
            end(job);
        } catch (RuntimeException e) {
            boolean stopped = job.isCancelRequested();
            log.warn("Ontology detection on '{}' {}: {}", source.getName(), stopped ? "cancelled" : "failed", e.getMessage());
            job.finish(stopped ? DetectionJob.State.CANCELLED : DetectionJob.State.FAILED,
                    stopped ? "Cancelled; the draft was not changed." : e.getMessage());
            end(job);
        } finally {
            running.remove(job.getId());
            QueryMonitorService.clearOrigin();
        }
    }

    /** Writes the end state; a lost lease means another instance already marked the run interrupted. */
    private void end(DetectionJob job) {
        try {
            if (!store.finish(job, instance.id())) log.warn("Ontology detection {} ended after its lease ran out", job.getId());
        } catch (RuntimeException e) {
            log.warn("End of ontology detection {} not recorded: {}", job.getId(), e.getMessage());
        }
    }

    /** Writes the phase at once rather than at the next renewal. */
    private void beat(DetectionJob job) {
        try {
            if (store.renew(job, instance.id(), leaseEnd()).cancelRequested()) job.requestCancel();
        } catch (RuntimeException e) {
            log.debug("Progress of ontology detection {} not written: {}", job.getId(), e.getMessage());
        }
    }

    /** Capisco's own table names, so detection on Capisco's database leaves them out. */
    private Set<String> capiscoTables() {
        try {
            return new HashSet<>(applicationDatabase.queryForList(
                    "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()", String.class));
        } catch (RuntimeException unreadable) {
            return Set.of();
        }
    }

    private static String originOf(DetectionJob job) {
        return "Ontology detection " + job.getId();
    }

    /** A shutdown records its runs as interrupted at once, rather than when their lease runs out. */
    @PreDestroy
    void stop() {
        leases.shutdownNow();
        for (DetectionJob job : running.values()) {
            job.finish(DetectionJob.State.FAILED, DetectionJobStore.INTERRUPTED);
            end(job);
        }
        executor.shutdownNow();
    }
}
