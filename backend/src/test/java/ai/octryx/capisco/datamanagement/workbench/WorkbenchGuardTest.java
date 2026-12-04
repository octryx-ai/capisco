package ai.octryx.capisco.datamanagement.workbench;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The console reads, and it uses the barrier the tiles use. The point of these is not that the
 * regexes work - they are tested where they live.
 */
class WorkbenchGuardTest {

    private final DatasetQueryService barrier = new DatasetQueryService(
            null, null, null, null, null, null, null, null, null, null);

    @Test
    @DisplayName("A plain read is a read")
    void readsPass() {
        assertEquals(DatasetQueryService.StatementKind.READ,
                barrier.validateQuery("SELECT * FROM model.customer"));
    }

    @Test
    @DisplayName("A write is refused")
    void writesRefused() {
        assertThrows(IllegalArgumentException.class,
                () -> barrier.validateQuery("DELETE FROM model.customer WHERE id > 0"));
    }

    @Test
    @DisplayName("A write hidden in a CTE is refused")
    void writingCteRefused() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> barrier.validateQuery(
                        "WITH gone AS (DELETE FROM model.customer RETURNING *) SELECT * FROM gone"));
        assertTrue(e.getMessage().contains("forbidden"), e.getMessage());
    }

    @Test
    @DisplayName("Two statements in one box are refused")
    void twoStatementsRefused() {
        assertThrows(IllegalArgumentException.class,
                () -> barrier.validateQuery("SELECT 1; SELECT 2"));
    }

    @Test
    @DisplayName("EXPLAIN of a read is allowed and known to be a plan, not rows")
    void explainIsItsOwnKind() {
        assertEquals(DatasetQueryService.StatementKind.EXPLAIN,
                barrier.validateQuery("EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM model.customer"));
    }

    @Test
    @DisplayName("EXPLAIN in front of a write is still a write")
    void explainDoesNotLaunder() {
        assertThrows(IllegalArgumentException.class,
                () -> barrier.validateQuery("EXPLAIN ANALYZE INSERT INTO t SELECT * FROM u"));
    }

    // ------------------------------------------------------------- the limit

    @Test
    @DisplayName("A limit is appended, and an existing one is left alone")
    void limitReachesThePlanner() throws Exception {
        Method wrap = WorkbenchService.class.getDeclaredMethod("wrap", String.class, int.class);
        wrap.setAccessible(true);

        /* The LIMIT is appended rather than enforced by fetching and cutting, so it reaches the planner. */
        assertTrue(String.valueOf(wrap.invoke(null, "SELECT * FROM t", 10)).endsWith("LIMIT 10"));
        assertEquals("SELECT * FROM t LIMIT 5",
                wrap.invoke(null, "SELECT * FROM t LIMIT 5", 200));
        // A trailing semicolon must not end up before the appended LIMIT.
        assertTrue(String.valueOf(wrap.invoke(null, "SELECT * FROM t;", 10)).endsWith("LIMIT 10"));
    }
}
