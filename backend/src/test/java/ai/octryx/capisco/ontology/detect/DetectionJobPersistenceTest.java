package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.ontology.OntologyTestDb;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Detection jobs live in the application database: a restarted or second instance reads them, a cancel reaches the
 * instance that runs the job, one run per workspace holds across instances, and a dead holder's run is freed.
 */
class DetectionJobPersistenceTest {

    private OntologyTestDb test;
    private DetectionJobStore store;
    private final InstanceRole first = new InstanceRole();
    private final InstanceRole second = new InstanceRole();

    @BeforeEach
    void setUp() {
        test = new OntologyTestDb();
        test.db.workspace("alpha");
        OwnershipTestDb.signIn("root", "ADMIN");
        store = new DetectionJobStore(test.db.jdbc);
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private DetectionJobs instance(InstanceRole role) {
        return new DetectionJobs(null, null, test.service(), test.db.ownership, null, null, null, store, role, 60);
    }

    private DetectionJob running(InstanceRole holder, Instant leaseUntil) {
        DetectionJob job = new DetectionJob("alpha", 7L, "Shop", "root");
        store.insert(job, holder.id(), holder.name(), leaseUntil);
        return job;
    }

    @Test
    @DisplayName("Another instance (or the same one after a restart) reads a finished job and the latest of the workspace")
    void jobsSurviveARestart() {
        DetectionJob job = running(first, Instant.now().plusSeconds(60));
        job.phase("merge", 12);
        job.finish(DetectionJob.State.DONE, null);
        assertTrue(store.finish(job, first.id()));

        DetectionJobs restarted = instance(second);
        DetectionJob read = restarted.job(job.getId()).orElseThrow();
        assertEquals(DetectionJob.State.DONE, read.getState());
        assertEquals(12, read.getQueries());
        assertEquals("Shop", read.getDataSourceName());
        assertEquals(job.getId(), restarted.latest("alpha").orElseThrow().getId());
    }

    @Test
    @DisplayName("Only one run per workspace, whichever instance starts the second")
    void oneRunPerWorkspaceAcrossInstances() {
        running(first, Instant.now().plusSeconds(60));
        IllegalStateException refused = assertThrows(IllegalStateException.class,
                () -> running(second, Instant.now().plusSeconds(60)));
        assertTrue(refused.getMessage().contains("already running"));
    }

    @Test
    @DisplayName("A cancel sent to another instance reaches the holder at its next renewal")
    void cancelReachesTheHolder() {
        DetectionJob job = running(first, Instant.now().plusSeconds(60));
        assertTrue(instance(second).cancel(job.getId()));
        DetectionJobStore.Renewal renewal = store.renew(job, first.id(), Instant.now().plusSeconds(60));
        assertTrue(renewal.held());
        assertTrue(renewal.cancelRequested());
        assertFalse(store.renew(job, second.id(), Instant.now().plusSeconds(60)).held(), "only the holder renews");
    }

    @Test
    @DisplayName("A run whose holder stopped renewing is marked interrupted and frees its workspace")
    void anExpiredLeaseFreesTheWorkspace() {
        DetectionJob dead = running(first, Instant.now().minusSeconds(1));
        DetectionJob read = instance(second).job(dead.getId()).orElseThrow();
        assertEquals(DetectionJob.State.FAILED, read.getState());
        assertEquals(DetectionJobStore.INTERRUPTED, read.getMessage());
        assertNotNull(read.getFinishedAt());
        assertDoesNotThrow(() -> running(second, Instant.now().plusSeconds(60)));
        assertFalse(store.finish(dead, first.id()), "the old holder can no longer write its end");
        assertFalse(instance(second).cancel(dead.getId()), "an interrupted run cannot be cancelled");
    }
}
