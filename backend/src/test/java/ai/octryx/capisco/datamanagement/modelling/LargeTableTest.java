package ai.octryx.capisco.datamanagement.modelling;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * What the plan says about a table nobody can afford to lock, at sizes a sandbox cannot produce.
 */
class LargeTableTest {

    private static final long TB = 1024L * 1024 * 1024 * 1024;

    private static SchemaDiff.Result planFor(long bytes, long rows, String from, String to) {
        SchemaObject table = SchemaObject.of(SchemaObject.TABLE, "events", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", rows, "bytes", bytes));
        SchemaObject wanted = SchemaObject.of(SchemaObject.COLUMN, "events.amount",
                to + " NOT NULL", SchemaObject.facts("table", "events", "position", 1));
        SchemaObject have = SchemaObject.of(SchemaObject.COLUMN, "events.amount",
                from + " NOT NULL", SchemaObject.facts("table", "events", "position", 1));

        return SchemaDiff.compute(
                new SchemaModelService.Model("u", "m", 1L, "model", List.of(table, wanted)),
                new SchemaFingerprint.Snapshot("prod", "model", Instant.now(),
                        List.of(table, have)),
                "model", false);
    }

    @Test
    @DisplayName("Five terabytes is quoted in hours, and called a maintenance window")
    void hoursNotBytes() {
        ChangeStep step = planFor(5 * TB, 4_000_000_000L, "bigint", "numeric(20,2)")
                .steps().get(0);
        String cost = String.valueOf(step.asMap().get("cost"));

        /*
         * The size alone does not say whether to run now or book a window, so a duration is given.
         */
        assertTrue(cost.contains("5.0 TB"), cost);
        assertTrue(cost.contains("hours"), cost);
        assertTrue(cost.contains("maintenance window"), cost);
        assertTrue(cost.contains("100 MB/s"), "the assumption has to be visible: " + cost);
    }

    @Test
    @DisplayName("At that size the single ALTER is named as the wrong approach")
    void theSingleAlterIsCalledOut() {
        ChangeStep step = planFor(5 * TB, 4_000_000_000L, "bigint", "numeric(20,2)")
                .steps().get(0);

        assertTrue(step.warnings().stream().anyMatch(w -> w.contains("fill it in batches")),
                "the well-known alternative has to be named, since this planner does not build"
                        + " it: " + step.warnings());
        assertTrue(step.warnings().stream().anyMatch(w -> w.contains("not a deployment step")),
                step.warnings().toString());
    }

    @Test
    @DisplayName("A small table gets no duration, because a precise-sounding one invites trust")
    void smallTablesSayNothing() {
        ChangeStep step = planFor(184 * 1024, 500, "bigint", "numeric(20,2)").steps().get(0);
        String cost = String.valueOf(step.asMap().get("cost"));

        assertFalse(cost.contains("Reckon"), cost);
        // The full stop after the size must survive the inserted duration.
        assertTrue(cost.contains("184.0 kB). An exclusive lock"), cost);
    }

    @Test
    @DisplayName("A middling table is quoted in minutes")
    void minutesForMiddling() {
        // 30 GB at 100 MB/s is about five minutes.
        String cost = StepClassifier.reading(StepClassifier.REWRITE, 50_000_000L,
                30L * 1024 * 1024 * 1024);
        assertTrue(cost.contains("minutes"), cost);
        assertFalse(cost.contains("hours"), cost);
    }

    @Test
    @DisplayName("Below the threshold the batching advice is not given")
    void adviceOnlyWhereItApplies() {
        // 10 GB rewrites in under two minutes, so no batched migration is suggested.
        ChangeStep step = planFor(10L * 1024 * 1024 * 1024, 20_000_000L, "bigint",
                "numeric(20,2)").steps().get(0);
        assertFalse(step.warnings().stream().anyMatch(w -> w.contains("in batches")),
                step.warnings().toString());
    }
}
