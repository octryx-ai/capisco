package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * The limit has to apply even when the word "LIMIT" occurs somewhere in the
 * query - a column may well be called something like CREDIT_LIMIT. Without a
 * limit the driver fetches the whole table and runs out of memory.
 */
class DatasetQueryLimitTest {

    private final DatasetQueryService service =
            new DatasetQueryService(null, null, null, null, null, null, null, null, null, null);

    // The LIMIT sits on a LINE OF ITS OWN. That is not cosmetic but the core: if
    // the query ended with a line comment, that comment swallowed the whole
    // LIMIT on the same line - and the query would run unbounded (see
    // SqlComposerTest).
    @Test
    void appendsLimitWhenQueryOnlyMentionsLimitInsideAColumnName() {
        String query = "SELECT CREDIT_LIMIT, MIN_ORDER_LIMIT FROM ORDERS";
        assertEquals(query + "\nLIMIT 200", service.addLimitToQueryInternal(query, 200, 0));
    }

    @Test
    void keepsAnExistingTrailingLimit() {
        String query = "SELECT * FROM ORDERS LIMIT 10";
        assertEquals(query, service.addLimitToQueryInternal(query, 200, 0));
    }

    @Test
    void keepsAnExistingLimitWithOffset() {
        String query = "SELECT * FROM ORDERS LIMIT 10 OFFSET 5";
        assertEquals(query, service.addLimitToQueryInternal(query, 200, 0));
    }

    @Test
    void addsOffsetWhenRequested() {
        String query = "SELECT * FROM ORDERS";
        assertEquals(query + "\nLIMIT 50 OFFSET 100", service.addLimitToQueryInternal(query, 50, 100));
    }

    @Test
    void unlimitedStaysUnlimited() {
        String query = "SELECT * FROM ORDERS";
        assertEquals(query, service.addLimitToQueryInternal(query, -1, 0));
    }

    @Test
    void missingOrUnlimitedRequestsFallBackToTheHardCap() {
        assertEquals(20000, service.capLimit(null));
        assertEquals(20000, service.capLimit(-1));
        assertEquals(20000, service.capLimit(0));
        assertEquals(20000, service.capLimit(999999));
    }

    @Test
    void reasonableLimitsArePassedThrough() {
        assertEquals(200, service.capLimit(200));
    }

    @Test
    void commentsDoNotMakeAQueryLookLikeTwoStatements() {
        // Hand-written statistics queries comment generously - semicolons in prose included
        service.validateQuery("""
                SELECT run_revision
                FROM demo.statistics_data
                WHERE autoflag_priority_weight = 50  -- weight-independent; any fixed weight works
                """);
    }

    @Test
    void keywordsInsideCommentsAndTextAreNotForbidden() {
        service.validateQuery("SELECT 1 /* create the baseline */ FROM t");
        service.validateQuery("SELECT 'drop table customers' AS note FROM t");
    }

    @Test
    void realSecondStatementsAndWriteAccessStayForbidden() {
        assertThrows(IllegalArgumentException.class,
                () -> service.validateQuery("SELECT 1 FROM t; DELETE FROM t"));
        assertThrows(IllegalArgumentException.class,
                () -> service.validateQuery("SELECT 1 FROM t UNION SELECT 1; DROP TABLE t"));
        assertThrows(IllegalArgumentException.class,
                () -> service.validateQuery("DELETE FROM customers"));
    }

    // ---------------------------------------------------------- WITH / EXPLAIN

    @Test
    void aReadOnlyCteIsAsReadingAsTheSelectItEndsIn() {
        assertEquals(DatasetQueryService.StatementKind.READ,
                service.validateQuery("WITH win AS (SELECT 1 AS a) SELECT a FROM win"));
    }

    @Test
    void aDataModifyingCteStaysForbidden() {
        // The verb stands in the text, and that is what the check catches - this
        // is the sentence "a CTE only reads" being true rather than assumed.
        assertThrows(IllegalArgumentException.class, () -> service.validateQuery(
                "WITH gone AS (DELETE FROM customers RETURNING id) SELECT id FROM gone"));
        assertThrows(IllegalArgumentException.class, () -> service.validateQuery(
                "WITH added AS (INSERT INTO customers (id) VALUES (1) RETURNING id) SELECT id FROM added"));
    }

    @Test
    void explainWithoutAnalyzePlansAndIsAllowed() {
        assertEquals(DatasetQueryService.StatementKind.EXPLAIN,
                service.validateQuery("EXPLAIN SELECT count(*) FROM customers"));
        assertEquals(DatasetQueryService.StatementKind.EXPLAIN,
                service.validateQuery("EXPLAIN VERBOSE SELECT count(*) FROM customers"));
        assertEquals(DatasetQueryService.StatementKind.EXPLAIN,
                service.validateQuery("EXPLAIN (FORMAT JSON) SELECT count(*) FROM customers"));
        assertEquals(DatasetQueryService.StatementKind.EXPLAIN,
                service.validateQuery("EXPLAIN WITH f AS (SELECT 1 AS a) SELECT a FROM f"));
    }

    @Test
    void explainAnalyzeIsAllowedBecauseItIsTheOnlyThingThatAnswersTheQuestion() {
        // Plain EXPLAIN prints estimates. "Why did this take ten seconds" is answered only by
        // measured values, and those need ANALYZE.
        for (String q : new String[]{
                "EXPLAIN ANALYZE SELECT count(*) FROM customers",
                "EXPLAIN ANALYSE SELECT count(*) FROM customers",
                "EXPLAIN (ANALYZE, BUFFERS) SELECT count(*) FROM customers",
                "EXPLAIN (ANALYZE false) SELECT count(*) FROM customers",
                "explain analyze select count(*) from customers",
                "EXPLAIN ANALYZE WITH f AS (SELECT 1 AS a) SELECT a FROM f"}) {
            assertEquals(DatasetQueryService.StatementKind.EXPLAIN, service.validateQuery(q), q);
        }
    }

    @Test
    void explainAnalyzeStillCannotReachAWrite() {
        // The reason ANALYZE is safe, stated as a test rather than as a comment:
        // a data-modifying CTE is refused by the writing word, not by the option.
        assertThrows(IllegalArgumentException.class, () -> service.validateQuery(
                "EXPLAIN ANALYZE WITH x AS (INSERT INTO t VALUES (1) RETURNING *) SELECT * FROM x"));
        assertThrows(IllegalArgumentException.class, () -> service.validateQuery(
                "EXPLAIN ANALYZE UPDATE customers SET name = 'x'"));
    }

    @Test
    void explainOfAWriteIsRefusedByItsSHAPE() {
        // Deliberately without relying on the keyword check: the head of the
        // EXPLAIN only accepts the two options Postgres knows in the bare form,
        // so a write behind EXPLAIN never even looks like a permitted EXPLAIN.
        assertThrows(IllegalArgumentException.class,
                () -> service.validateQuery("EXPLAIN INSERT INTO customers (id) SELECT 1"));
        assertThrows(IllegalArgumentException.class,
                () -> service.validateQuery("EXPLAIN DELETE FROM customers WHERE id IN (SELECT 1)"));
        assertThrows(IllegalArgumentException.class,
                () -> service.validateQuery("EXPLAIN TABLE customers"));
    }

    @Test
    void everythingElseStaysRefused() {
        assertThrows(IllegalArgumentException.class, () -> service.validateQuery("ANALYZE customers"));
        assertThrows(IllegalArgumentException.class, () -> service.validateQuery("VACUUM customers"));
        assertThrows(IllegalArgumentException.class, () -> service.validateQuery("COPY customers TO stdout"));
        assertThrows(IllegalArgumentException.class, () -> service.validateQuery("  "));
    }

    @Test
    void anExplainGetsNoLimitAppended() {
        // The plan for "... LIMIT 20000" is a DIFFERENT plan from the one the
        // page runs - the appended limit would answer about a query nobody asked
        // about. The driver-side maxRows still bounds the result.
        String query = "EXPLAIN SELECT * FROM ORDERS";
        assertEquals(query, service.addLimitToQueryInternal(query, 200, 0));
        assertEquals("EXPLAIN SELECT * FROM ORDERS\n WHERE (t.tenantid IN ('1'))",
                service.addLimitToQueryInternal(
                        "EXPLAIN SELECT * FROM ORDERS\n WHERE (t.tenantid IN ('1'))", 200, 0));
    }
}
