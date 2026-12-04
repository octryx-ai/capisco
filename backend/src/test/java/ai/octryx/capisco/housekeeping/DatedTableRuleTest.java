package ai.octryx.capisco.housekeeping;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The age rule plus the condition that travels with it: events go only once finished, approvals once answered.
 * Counting and deleting must use the same condition.
 */
class DatedTableRuleTest {

    @Test
    @DisplayName("Without a condition it is age alone")
    void plainAgeRule() {
        Spy jdbc = new Spy();
        rule(jdbc, null).wouldRemove(30);

        assertEquals("SELECT count(*) FROM workflow_events WHERE triggered_at < ?",
                jdbc.statements.get(0));
    }

    @Test
    @DisplayName("With a condition, age AND the condition - never age alone")
    void conditionIsCarried() {
        Spy jdbc = new Spy();
        rule(jdbc, "status IN ('SENT', 'FAILED', 'CANCELLED')").wouldRemove(395);

        String sql = jdbc.statements.get(0);
        assertTrue(sql.contains("triggered_at < ?"), sql);
        assertTrue(sql.contains("AND (status IN ('SENT', 'FAILED', 'CANCELLED'))"),
                "an event still waiting to be sent must not be reachable by this: " + sql);
    }

    @Test
    @DisplayName("Counting and deleting ask the same question")
    void previewAndRemovalCannotDrift() {
        Spy jdbc = new Spy();
        DatedTableRule rule = rule(jdbc, "status IN ('SENT')");

        rule.wouldRemove(90);
        rule.remove(90);

        String counted = jdbc.statements.get(0);
        String deleted = jdbc.statements.get(1);
        // The tail after the table name is the whole rule. Comparing it is what
        // makes "the screen said 400 and the night removed 4000" impossible.
        assertEquals(counted.substring(counted.indexOf(" WHERE ")),
                deleted.substring(deleted.indexOf(" WHERE ")),
                "the preview would be telling somebody a different number than the run uses");
    }

    @Test
    @DisplayName("The cutoff is the configured age, not something near it")
    void theCutoffIsTheSetting() {
        Spy jdbc = new Spy();
        rule(jdbc, null).wouldRemove(395);

        java.sql.Timestamp used = (java.sql.Timestamp) jdbc.arguments.get(0)[0];
        long days = java.time.Duration.between(used.toInstant(), java.time.Instant.now()).toDays();
        // A day of slack for the clock; tight enough that days confused with
        // hours or months shows up immediately.
        assertTrue(days >= 394 && days <= 396, "cutoff was " + days + " days ago, expected 395");
    }

    @Test
    @DisplayName("A table name that is not a plain identifier is refused at construction")
    void identifiersAreNotSmuggledIn() {
        // Never user input today, and this is what keeps it that way if somebody
        // later wires a rule up to a form.
        assertThrows(IllegalArgumentException.class,
                () -> new DatedTableRule(new Spy(), "bad", "Bad", "…",
                        "events; DROP TABLE users", "triggered_at", 30, 1));
        assertThrows(IllegalArgumentException.class,
                () -> new DatedTableRule(new Spy(), "bad", "Bad", "…",
                        "workflow_events", "triggered_at)--", 30, 1));
    }

    private static DatedTableRule rule(JdbcTemplate jdbc, String onlyWhere) {
        return new DatedTableRule(jdbc, "workflow-events", "Workflow events", "…",
                "workflow_events", "triggered_at", 395, 30, onlyWhere);
    }

    /** Records the SQL instead of running it. */
    private static class Spy extends JdbcTemplate {
        final List<String> statements = new ArrayList<>();
        final List<Object[]> arguments = new ArrayList<>();

        @Override
        public <T> T queryForObject(String sql, Class<T> required, Object... args) {
            statements.add(sql);
            arguments.add(args);
            return required.cast(0L);
        }

        @Override
        public int update(String sql, Object... args) {
            statements.add(sql);
            arguments.add(args);
            return 0;
        }
    }
}
