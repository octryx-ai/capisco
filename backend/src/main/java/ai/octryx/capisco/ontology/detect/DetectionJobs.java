package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.concurrent.DelegatingSecurityContextRunnable;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Runs detection in the background, one run per ontology at a time, and merges the result into the draft. A run can
 * be cancelled: the next query is not started and the running one is cancelled through the query monitor.
 */
@Service
public class DetectionJobs {

    public static final String ORIGIN = "ONTOLOGY_DETECTION";
    private static final Logger log = LoggerFactory.getLogger(DetectionJobs.class);
    private static final int MAX_NAME_CANDIDATES = 200;

    private final Map<String, DetectionJob> jobs = new ConcurrentHashMap<>();
    private final ExecutorService executor = Executors.newFixedThreadPool(2, r -> {
        Thread t = new Thread(r, "ontology-detection");
        t.setDaemon(true);
        return t;
    });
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
                         QueryMonitorService monitoring, JdbcTemplate applicationDatabase) {
        this.dataSources = dataSources;
        this.settings = settings;
        this.versions = versions;
        this.owners = versions.owners();
        this.ownership = ownership;
        this.connections = connections;
        this.monitoring = monitoring;
        this.applicationDatabase = applicationDatabase;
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
        synchronized (jobs) {
            boolean busy = jobs.values().stream().anyMatch(j -> j.getWorkspace().equals(workspace)
                    && j.getState() == DetectionJob.State.RUNNING);
            if (busy) throw new IllegalStateException("A detection is already running for this workspace.");
            DetectionJob job = new DetectionJob(workspace, source.getId(), source.getName(),
                    SecurityContextHolder.getContext().getAuthentication().getName());
            jobs.put(job.getId(), job);
            executor.submit(new DelegatingSecurityContextRunnable(() -> run(job, source)));
            return job;
        }
    }

    public Optional<DetectionJob> job(String id) {
        return Optional.ofNullable(jobs.get(id));
    }

    /** Database sources an ontology of this scope may read: Global ones assigned to its workspace. */
    public boolean usableIn(DataSource source, OntologyScope scope) {
        return ownership.usableIn(OwnedKind.DATA_SOURCE, String.valueOf(source.getId()),
                WorkspaceOwnership.Owner.GLOBAL, scope.workspaceId());
    }

    public Optional<DetectionJob> latest(String workspace) {
        return jobs.values().stream().filter(j -> j.getWorkspace().equals(workspace))
                .max(java.util.Comparator.comparing(DetectionJob::getStartedAt));
    }

    /** Stops the run: no further query starts, and the one in flight is cancelled at the database. */
    public boolean cancel(String id) {
        DetectionJob job = jobs.get(id);
        if (job == null) return false;
        owners.requireBuild(owners.scope(job.getWorkspace()));
        if (job.getState() != DetectionJob.State.RUNNING) return false;
        job.requestCancel();
        monitoring.running().stream()
                .filter(r -> r.origin != null && ORIGIN.equals(r.origin.kind()) && originOf(job).equals(r.origin.detail()))
                .forEach(r -> monitoring.cancel(r.id));
        return true;
    }

    private void run(DetectionJob job, DataSource source) {
        QueryMonitorService.setOrigin(ORIGIN, originOf(job));
        try {
            SourceQueries queries = connections.open(source, job::isCancelRequested);
            job.phase("catalog", 0);
            SchemaSnapshot snapshot = CatalogReader.forSource(source.getDriverClass(), source.getConnectionUrl())
                    .read(queries);
            snapshot = TechnicalTables.without(snapshot, capiscoTables());
            job.tables(snapshot.tables().size());
            OntologySourceSetting setting = settings.findByDataSourceId(source.getId()).orElseGet(OntologySourceSetting::new);
            ValueOverlap overlap = setting.isOverlapCheck() ? new ValueOverlap(queries, setting.getSampleSize()) : null;
            job.phase("suggestions", queries.queriesRun());
            Set<String> hidden = new HashSet<>();
            if (source.getTenantColumn() != null && !source.getTenantColumn().isBlank()) hidden.add(source.getTenantColumn());
            if (source.getUserColumn() != null && !source.getUserColumn().isBlank()) hidden.add(source.getUserColumn());
            SuggestionBuilder builder = new SuggestionBuilder(source.getName(), overlap, MAX_NAME_CANDIDATES, hidden);
            OntologyModel detected = builder.withTaxonomies(new TaxonomyDetection(source.getName(), queries,
                    setting.isOverlapCheck() ? setting.getSampleSize() : 0, builder.hiddenColumns())).build(snapshot);
            if (job.isCancelRequested()) throw new CancellationException();
            job.phase("merge", queries.queriesRun());
            OntologyScope scope = owners.scope(job.getWorkspace());
            OntologyModel existing = OntologyJson.read(versions.openDraft(scope).getModel());
            DetectionMerge.Result result = DetectionMerge.merge(existing, detected, source.getName());
            versions.saveDraft(scope, result.model());
            job.done(result, queries.queriesRun());
        } catch (CancellationException cancelled) {
            job.finish(DetectionJob.State.CANCELLED, "Cancelled; the draft was not changed.");
        } catch (RuntimeException e) {
            boolean stopped = job.isCancelRequested();
            log.warn("Ontology detection on '{}' {}: {}", source.getName(), stopped ? "cancelled" : "failed", e.getMessage());
            job.finish(stopped ? DetectionJob.State.CANCELLED : DetectionJob.State.FAILED,
                    stopped ? "Cancelled; the draft was not changed." : e.getMessage());
        } finally {
            QueryMonitorService.clearOrigin();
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

    @PreDestroy
    void stop() {
        executor.shutdownNow();
    }
}
