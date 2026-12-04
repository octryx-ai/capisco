package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Values for a query travel as PreparedStatement parameters. Since the grid tile filters on the
 * server, part of the WHERE condition comes from an input field.
 */
class QueryParameterTest {

    private final DatasetQueryService service =
            new DatasetQueryService(null, null, null, null, null, null, null, null, null, null);

    /**
     * Without values everything stays as before, even with a question mark in the query (in
     * Postgres also a jsonb operator).
     */
    @Test
    void withoutParametersNothingChanges() {
        assertArrayEquals(new Object[0],
                service.checkParameters("SELECT * FROM order_events", null));
        assertArrayEquals(new Object[0],
                service.checkParameters("SELECT * FROM order_events", List.of()));
        assertArrayEquals(new Object[0],
                service.checkParameters("SELECT * FROM t WHERE data ? 'key'", List.of()));
    }

    @Test
    void valuesArriveInPlaceholderOrder() {
        Object[] values = service.checkParameters(
                "SELECT * FROM t WHERE a = ? AND b > ?",
                Arrays.asList("links", 7));
        assertArrayEquals(new Object[]{"links", 7}, values);
    }

    /** Too few values are reported up front with a readable message, not as a driver 500. */
    @Test
    void tooFewValuesAreNoticed() {
        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.checkParameters("SELECT * FROM t WHERE a = ? AND b = ?", List.of("x")));
        assertEquals("The query has 2 placeholders, but the number of values sent was 1.",
                error.getMessage());
    }

    /**
     * The more dangerous case: too many values would be cut off at the end, the
     * query would run through with half a condition - that is, with too many
     * rows that look like a result.
     */
    @Test
    void tooManyValuesAreNoticed() {
        assertThrows(IllegalArgumentException.class,
                () -> service.checkParameters("SELECT * FROM t WHERE a = ?", Arrays.asList("x", "y")));
    }

    /**
     * A question mark inside a string or inside a comment is not a placeholder.
     * If it were counted, every query with a question mark in its text would
     * stop being executable.
     */
    @Test
    void questionMarksInTextAndCommentsDoNotCount() {
        assertArrayEquals(new Object[]{"x"}, service.checkParameters(
                "SELECT '???' AS question FROM t -- really? yes\nWHERE a = ?",
                List.of("x")));
        assertArrayEquals(new Object[]{"x"}, service.checkParameters(
                "SELECT * FROM t /* does this fit? */ WHERE a = ? AND b = 'how?'",
                List.of("x")));
    }

    /**
     * What a PreparedStatement can set is a short list. Anything else would turn
     * into an opaque exception when set - or, depending on the driver, into a
     * string from {@code toString()}, and thereby into a condition nobody meant.
     */
    @Test
    void onlySimpleValues() {
        assertArrayEquals(new Object[]{null, "text", 1, 2.5, true},
                service.checkParameters("SELECT * FROM t WHERE a=? AND b=? AND c=? AND d=? AND e=?",
                        Arrays.asList(null, "text", 1, 2.5, true)));

        assertThrows(IllegalArgumentException.class,
                () -> service.checkParameters("SELECT * FROM t WHERE a = ?",
                        List.of(List.of("verschachtelt"))));
    }
}
