package ai.octryx.capisco.datamanagement.advisor;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * What the advisor must not get wrong.
 *
 * <p>Both cases here are mistakes such an advisor can easily make; one of them
 * deletes data.
 */
class QueryPlanAdvisorTest {

    /**
     * The advisor takes a statement from a user and, with ANALYZE, runs it. Without the barrier,
     * asking it about {@code DELETE FROM event WHERE status = 'FLAGGED'} deletes those rows and
     * hands back a tidy report on how the delete could be made faster.
     */
    @Test
    @DisplayName("A write is refused before anything is planned or run")
    void writesAreRefused() {
        DatasetQueryService barrier = new DatasetQueryService(
                null, null, null, null, null, null, null, null, null, null);
        QueryPlanAdvisor advisor = new QueryPlanAdvisor(null, barrier);

        // No data source is touched: the refusal happens before the statement
        // reaches the database at all.
        assertThrows(IllegalArgumentException.class,
                () -> advisor.advise(null, "DELETE FROM event WHERE status = 'FLAGGED'",
                        true, null));
        assertThrows(IllegalArgumentException.class,
                () -> advisor.advise(null, "UPDATE event SET status = 'OK'", false, null));
    }

    @Test
    @DisplayName("Columns are read out of a filter, and words that are not columns are not")
    void columnsAreFound() {
        assertEquals(List.of("status"),
                QueryPlanAdvisor.columnsIn("(event.status = 'FLAGGED'::text)"));
        assertEquals(List.of("customer", "happened_at"),
                QueryPlanAdvisor.columnsIn(
                        "((customer = 42) AND (happened_at >= '2026-01-01'::timestamp))"));

        /*
         * The type name after :: and the boolean connectives sit in the same
         * text as the columns. Proposing an index on "text" or on "and" would
         * be a statement that fails, offered with confidence.
         */
        List<String> found = QueryPlanAdvisor.columnsIn(
                "((a = 'x'::text) AND (b = true) OR (c IS NULL))");
        assertFalse(found.contains("text"), found.toString());
        assertFalse(found.contains("and"), found.toString());
        assertTrue(found.containsAll(List.of("a", "b", "c")), found.toString());
    }

    @Test
    @DisplayName("Advice is ordered worst first, and an index before a rewrite")
    void ordering() {
        Advice certainIndex = new Advice(Advice.INDEX, Advice.CERTAIN, "t", "n", "f", "w", "a",
                null, null, java.util.Map.of());
        Advice certainQuery = new Advice(Advice.QUERY, Advice.CERTAIN, "t", "n", "f", "w", "a",
                null, null, java.util.Map.of());
        Advice softIndex = new Advice(Advice.INDEX, Advice.WORTH_A_LOOK, "t", "n", "f", "w", "a",
                null, null, java.util.Map.of());

        assertTrue(Advice.rank(certainIndex) < Advice.rank(certainQuery),
                "at equal confidence the index comes first - it does not need the query's"
                        + " author to be available");
        assertTrue(Advice.rank(certainQuery) < Advice.rank(softIndex),
                "confidence outranks kind");
    }

    @Test
    @DisplayName("Nothing found is said as a sentence that still helps")
    void nothingFound() {
        String reading = Advice.reading(List.of(), 0);
        assertTrue(reading.contains("narrowing what is asked for"),
                "a report that only says 'nothing found' sends somebody away with the same"
                        + " problem: " + reading);
    }

    @Test
    @DisplayName("The headline separates a schema change from a statement change")
    void headlineSeparatesTheTwo() {
        String reading = Advice.reading(List.of(
                new Advice(Advice.INDEX, Advice.CERTAIN, "t", "n", "f", "w", "a", null, null,
                        java.util.Map.of()),
                new Advice(Advice.QUERY, Advice.LIKELY, "t", "n", "f", "w", "a", null, null,
                        java.util.Map.of())), 15828);

        /*
         * Where it is fixed decides who fixes it. Handing somebody an index
         * recommendation for what is really a predicate problem costs a
         * maintenance window and leaves the query slow.
         */
        assertTrue(reading.contains("15828 ms"), reading);
        assertTrue(reading.contains("goes through a model and a plan"), reading);
        assertTrue(reading.contains("where the statement was written"), reading);
    }
}
