package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Nested;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The line comment at the end of a query. These tests check the PLATFORM, not the queries of this
 * installation.
 */
class SqlComposerTest {

    /**
     * What is left of the SQL after Postgres has dropped the line comments. This checks the MEANING
     * and not the textual form: the question is not where a line break sits but whether the
     * appended clause reaches the database at all.
     */
    private static String whatPostgresSees(String sql) {
        return sql.lines()
                .map(row -> row.replaceAll("--.*$", ""))
                .reduce("", (a, b) -> a.isEmpty() ? b : a + "\n" + b);
    }

    /** A swallowed bracket shows up as an imbalance. */
    private static void parenthesesBalanced(String visible) {
        long opening = visible.chars().filter(c -> c == '(').count();
        long closing = visible.chars().filter(c -> c == ')').count();
        assertEquals(opening, closing, "parentheses are not balanced: " + visible);
    }

    // ------------------------------------------------------------ Building blocks

    @Test
    @DisplayName("withoutTrailingSemicolon removes whitespace and semicolons in any order")
    void closingCharacter() {
        assertEquals("SELECT 1 FROM t", SqlComposer.withoutTrailingSemicolon("  SELECT 1 FROM t ;  "));
        assertEquals("SELECT 1 FROM t", SqlComposer.withoutTrailingSemicolon("SELECT 1 FROM t;;"));
        assertEquals("SELECT 'a;b' FROM t", SqlComposer.withoutTrailingSemicolon("SELECT 'a;b' FROM t"));
        assertEquals("", SqlComposer.withoutTrailingSemicolon(null));
        assertEquals("", SqlComposer.withoutTrailingSemicolon("   "));
    }

    @Test
    @DisplayName("The closing parenthesis stays visible when the query ends in a comment")
    void embeddingSurvivesTheComment() {
        String visible = whatPostgresSees(
                SqlComposer.embed("SELECT a FROM t   -- only the active ones", "query_result"));

        assertTrue(visible.contains(") AS query_result"), visible);
        parenthesesBalanced(visible);
    }

    @Test
    @DisplayName("The appended clause reaches the database, even after a comment")
    void appendingSurvivesTheComment() {
        String base = "SELECT a FROM t   -- only the active ones";

        assertTrue(whatPostgresSees(SqlComposer.append(base, "LIMIT 200")).contains("LIMIT 200"));
        assertTrue(whatPostgresSees(SqlComposer.append(base, "WHERE (x = 1)")).contains("WHERE (x = 1)"));
    }

    @Test
    @DisplayName("An empty addition leaves the query unchanged")
    void anEmptyAddition() {
        assertEquals("SELECT a FROM t", SqlComposer.append("SELECT a FROM t", ""));
        assertEquals("SELECT a FROM t", SqlComposer.append("SELECT a FROM t", null));
        assertEquals("SELECT a FROM t", SqlComposer.append("SELECT a FROM t", "  "));
    }

    @Test
    @DisplayName("A semicolon does not push the clause behind the end of the statement")
    void aSemicolonBeforeTheClause() {
        assertEquals("SELECT a FROM t\nLIMIT 5", SqlComposer.append("SELECT a FROM t;", "LIMIT 5"));
    }

    // ---------------------------------------------------- The real callers

    @Nested
    @DisplayName("The limit must not disappear into a comment")
    class RowLimit {

        private final DatasetQueryService service =
                new DatasetQueryService(null, null, null, null, null, null, null, null, null, null);

        /**
         * The most expensive case of the whole trap: here NOTHING fails. If the
         * LIMIT ends up in the comment, the SQL is valid and runs without an
         * upper bound - exactly the unbounded pull into the heap that capLimit
         * is meant to prevent.
         */
        @Test
        @DisplayName("A query that ends in a line comment still gets its LIMIT")
        void theLimitStillAppliesAfterAComment() {
            String query = "SELECT a FROM events   -- weight-independent, any fixed weight works";

            String visible = whatPostgresSees(service.addLimitToQueryInternal(query, 200, 0));

            assertTrue(visible.contains("LIMIT 200"),
                    "without a line break the LIMIT sits in the comment and does nothing: " + visible);
        }

        @Test
        @DisplayName("The same with an offset")
        void aLimitWithOffsetStillAppliesAfterAComment() {
            String query = "SELECT a FROM events   -- note";

            String visible = whatPostgresSees(service.addLimitToQueryInternal(query, 50, 100));

            assertTrue(visible.contains("LIMIT 50 OFFSET 100"), visible);
        }
    }

    @Nested
    @DisplayName("The tenant condition must not disappear into a comment")
    class TenantFilter {

        private final SQLQueryModifier modifier = new SQLQueryModifier();
        private static final String CONDITION = "t.TENANT_ID IN (7)";

        /**
         * The MOST DANGEROUS case. If the condition lands in the comment, the SQL is valid - and
         * returns the rows of ALL tenants.
         */
        @Test
        @DisplayName("A query that ends in a line comment still gets its WHERE")
        void theConditionStillAppliesAfterAComment() {
            String query = "SELECT * FROM ORDERS t   -- all bookings";

            String visible = whatPostgresSees(modifier.injectRlsClauses(query, List.of(CONDITION)));

            assertTrue(visible.contains("WHERE (" + CONDITION + ")"),
                    "without a line break the tenant condition sits in the comment and filters nothing: "
                            + visible);
        }

        @Test
        @DisplayName("The extending AND does not land in the comment either")
        void andStillAppliesAfterAComment() {
            String query = "SELECT * FROM ORDERS t WHERE t.a = 1   -- only this one";

            String visible = whatPostgresSees(modifier.injectRlsClauses(query, List.of(CONDITION)));

            assertTrue(visible.contains("AND (" + CONDITION + ")"), visible);
        }

        @Test
        @DisplayName("A semicolon stays at the end, the condition in front of it")
        void theSemicolonStaysAtTheEnd() {
            String query = "SELECT * FROM ORDERS t   -- all bookings\n;";

            String result = modifier.injectRlsClauses(query, List.of(CONDITION));

            assertTrue(whatPostgresSees(result).contains("WHERE (" + CONDITION + ")"), result);
            assertTrue(result.stripTrailing().endsWith(";"), result);
        }
    }
}
