package ai.octryx.capisco.ontology.detect;

import com.fasterxml.jackson.annotation.JsonIgnore;

import java.time.Instant;
import java.util.UUID;

/** The state of one detection run, as the review editor polls it. */
public class DetectionJob {

    public enum State { RUNNING, DONE, FAILED, CANCELLED }

    private final String id;
    private final String workspace;
    private final Long dataSourceId;
    private final String dataSourceName;
    private final String startedBy;
    private final Instant startedAt;
    private volatile State state = State.RUNNING;
    private volatile String phase = "starting";
    private volatile String message;
    private volatile Instant finishedAt;
    private volatile int queries;
    private volatile int tables;
    private volatile int newTypes;
    private volatile int newRelations;
    private volatile int newTimeEvents;
    private volatile int newTaxonomies;
    private volatile int newSpecializations;
    private volatile boolean cancelRequested;

    public DetectionJob(String workspace, Long dataSourceId, String dataSourceName, String startedBy) {
        this(UUID.randomUUID().toString(), workspace, dataSourceId, dataSourceName, startedBy, Instant.now());
    }

    DetectionJob(String id, String workspace, Long dataSourceId, String dataSourceName, String startedBy, Instant startedAt) {
        this.id = id;
        this.workspace = workspace;
        this.dataSourceId = dataSourceId;
        this.dataSourceName = dataSourceName;
        this.startedBy = startedBy;
        this.startedAt = startedAt;
    }

    /** The state as the job table holds it, for a job read back from there. */
    void restore(State stored, String storedPhase, String text, Instant finished, int[] counts, boolean cancel) {
        state = stored;
        phase = storedPhase;
        message = text;
        finishedAt = finished;
        queries = counts[0];
        tables = counts[1];
        newTypes = counts[2];
        newRelations = counts[3];
        newTimeEvents = counts[4];
        newTaxonomies = counts[5];
        newSpecializations = counts[6];
        cancelRequested = cancel;
    }

    /** Queries, tables and the new element counts, in the order {@link #restore} reads them. */
    int[] counts() {
        return new int[]{queries, tables, newTypes, newRelations, newTimeEvents, newTaxonomies, newSpecializations};
    }

    void phase(String next, int queriesSoFar) {
        phase = next;
        queries = queriesSoFar;
    }

    void tables(int count) {
        tables = count;
    }

    void done(DetectionMerge.Result result, int queriesRun) {
        newTypes = result.newTypes();
        newRelations = result.newRelations();
        newTimeEvents = result.newTimeEvents();
        newTaxonomies = result.newTaxonomies();
        newSpecializations = result.newSpecializations();
        queries = queriesRun;
        finish(State.DONE, null);
    }

    void finish(State end, String text) {
        state = end;
        message = text;
        phase = end.name().toLowerCase();
        finishedAt = Instant.now();
    }

    void requestCancel() {
        cancelRequested = true;
    }

    @JsonIgnore
    public boolean isCancelRequested() {
        return cancelRequested;
    }

    public String getId() { return id; }
    public String getWorkspace() { return workspace; }
    public Long getDataSourceId() { return dataSourceId; }
    public String getDataSourceName() { return dataSourceName; }
    public String getStartedBy() { return startedBy; }
    public Instant getStartedAt() { return startedAt; }
    public State getState() { return state; }
    public String getPhase() { return phase; }
    public String getMessage() { return message; }
    public Instant getFinishedAt() { return finishedAt; }
    public int getQueries() { return queries; }
    public int getTables() { return tables; }
    public int getNewTypes() { return newTypes; }
    public int getNewRelations() { return newRelations; }
    public int getNewTimeEvents() { return newTimeEvents; }
    public int getNewTaxonomies() { return newTaxonomies; }
    public int getNewSpecializations() { return newSpecializations; }
}
