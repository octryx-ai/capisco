package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The tenant condition has to go onto the TOPMOST query - not onto the first place that happens to
 * look like a WHERE.
 */
class TenantConditionPlacementTest {

    private final SQLQueryModifier modifier = new SQLQueryModifier();

    private static final String CONDITION = "t.TENANT_ID IN ('T1', 'T2')";

    // ------------------------------------------------------- Detecting the level

    @Test
    @DisplayName("The WHERE of the subquery does not determine the insertion point")
    void theSubquerysWhereDoesNotCount() {
        // The most frequent shape in the set: an outer shell with an alias, and
        // inside it the actual query including a WHERE of its own.
        String query = "SELECT * FROM ( SELECT a, TENANT_ID FROM ORDERS o"
                + " WHERE o.status = 1 ) t WHERE t.a > 0 ORDER BY t.a";

        String result = modifier.injectRlsClauses(query, List.of(CONDITION));

        // The condition belongs after the OUTER WHERE, not after the inner one.
        assertTrue(result.indexOf(CONDITION) > result.indexOf("t.a > 0"),
                "the condition has to go to the outer WHERE: " + result);
        assertTrue(result.indexOf(CONDITION) < result.indexOf("ORDER BY"),
                "and before the sorting: " + result);
        assertTrue(result.contains("o.status = 1 ) t WHERE"),
                "the subquery stays unchanged: " + result);
    }

    @Test
    @DisplayName("An ORDER BY in the subquery must not determine the insertion point")
    void anOrderByInASubqueryDoesNotCount() {
        // The condition belongs to the outer query, not inside the bracket before the subquery's ORDER BY.
        String query = "SELECT * FROM ORDERS t WHERE t.id IN (SELECT id FROM sub ORDER BY x) AND t.st = 1";

        String result = modifier.injectRlsClauses(query, List.of(CONDITION));

        assertTrue(result.contains("(SELECT id FROM sub ORDER BY x)"),
                "the subquery has to stay untouched: " + result);
        assertTrue(result.indexOf(CONDITION) > result.indexOf("t.st = 1"),
                "the condition belongs at the end of the topmost condition: " + result);
    }

    @Test
    @DisplayName("A FROM in the select list does not supply the table prefix")
    void thePrefixComesFromTheOuterFrom() {
        // "SELECT (SELECT count(*) FROM y ...) AS c, t.* FROM ORDERS t":
        // the first FROM in the text belongs to y - a FOREIGN table.
        String query = "SELECT (SELECT count(*) FROM y WHERE y.a = 1) AS c, t.* FROM ORDERS t";

        assertEquals("t.", modifier.tablePrefix(query));
    }

    @Test
    @DisplayName("A WHERE in the select list is not the WHERE of the query")
    void aWhereInTheSelectListDoesNotCount() {
        String query = "SELECT (SELECT count(*) FROM y WHERE y.a = 1) AS c, t.* FROM ORDERS t";

        String result = modifier.injectRlsClauses(query, List.of(CONDITION));

        assertTrue(result.contains("WHERE y.a = 1)"),
                "the subquery stays as it was: " + result);
        // Whitespace collapsed: since the rework the WHERE sits on a line of its
        // own (otherwise a line comment at the end swallows the condition, see
        // SqlComposerTest). What is checked is the placement, not the textual form.
        assertTrue(result.trim().replaceAll("\\s+", " ")
                        .endsWith("FROM ORDERS t WHERE (" + CONDITION + ")"),
                "a new WHERE belongs to the topmost query: " + result);
    }

    // ------------------------------------------------------------- Prefix

    @Test
    @DisplayName("Nested parentheses: the alias belongs to the matching parenthesis")
    void aliasOfTheMatchingParen() {
        // The first closing bracket belongs to the INNER subquery. Whoever takes
        // it qualifies with "inner" instead of with "outer".
        String query = "SELECT * FROM ( SELECT a FROM ( SELECT b FROM x ) innen ) aussen WHERE a = 1";

        assertEquals("aussen.", modifier.tablePrefix(query));
    }

    @Test
    @DisplayName("Comments and strings do not fool the level counting")
    void commentsAndStringsDoNotCount() {
        // An unpaired bracket in a comment or in the text would shift a naive
        // bracket count permanently.
        String query = "SELECT a -- an opening parenthesis ( in the comment\n"
                + " , 'also ) in the text' AS s FROM ORDERS t WHERE t.a = 1 ORDER BY a";

        assertEquals("t.", modifier.tablePrefix(query));

        String result = modifier.injectRlsClauses(query, List.of(CONDITION));
        assertTrue(result.indexOf(CONDITION) < result.indexOf("ORDER BY"), result);
        assertTrue(result.indexOf(CONDITION) > result.indexOf("t.a = 1"), result);
    }

    @Test
    @DisplayName("A doubled quote does not end the string")
    void aDoubledQuote() {
        String query = "SELECT 'O''Brien (x' AS n FROM ORDERS t ORDER BY n";

        assertEquals("t.", modifier.tablePrefix(query));
    }

    // ------------------------------------------------------------- Limits

    @Test
    @DisplayName("A UNION on the top level is rejected, not filtered by halves")
    void aSetOperatorIsRejected() {
        // An appended condition would hit only the last branch - the rows of the
        // first would run through unfiltered. Better to abort loudly.
        String query = "SELECT a FROM ORDERS o UNION ALL SELECT a FROM ORDERS_ARCHIVE arc WHERE arc.status = 'X'";

        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> modifier.injectRlsClauses(query, List.of(CONDITION)));
        assertTrue(ex.getMessage().contains("UNION"), ex.getMessage());
    }

    @Test
    @DisplayName("A UNION inside a subquery is harmless - the wrapper carries the condition")
    void aSetOperatorInASubqueryIsAllowed() {
        // Here the topmost query is ONE query; the set operator lies below it
        // and is enclosed by the condition.
        String query = "SELECT * FROM ( SELECT a, TENANT_ID FROM x"
                + " UNION ALL SELECT a, TENANT_ID FROM y ) t ORDER BY a";

        String result = modifier.injectRlsClauses(query, List.of(CONDITION));

        assertTrue(result.contains("WHERE (" + CONDITION + ")"), result);
        assertTrue(result.indexOf("WHERE") > result.indexOf("UNION ALL"),
                "the condition belongs behind the parenthesis: " + result);
    }

    @Test
    @DisplayName("Without a tenant condition even a UNION stays untouched")
    void noRejectionWithoutACondition() {
        // An ADMIN and a source without a tenant column arrive here without any
        // clauses - no query may become impossible for them.
        String query = "SELECT a FROM x UNION ALL SELECT a FROM y";

        assertEquals(query, modifier.injectRlsClauses(query, List.of()));
    }

    @Test
    @DisplayName("A trailing semicolon does not push the condition behind the end")
    void semicolonAtEnd() {
        String query = "SELECT a FROM ORDERS t;";

        String result = modifier.injectRlsClauses(query, List.of(CONDITION));

        assertTrue(result.trim().endsWith(";"), result);
        assertTrue(result.indexOf(CONDITION) < result.indexOf(";"),
                "the condition has to sit BEFORE the semicolon: " + result);
        assertFalse(result.contains(";" + " WHERE"), result);
    }

    @Test
    @DisplayName("WITH on the top level: the condition hits the query, not the CTE")
    void aCteIsLeftUntouched() {
        String query = "WITH v AS (SELECT * FROM ORDERS WHERE x = 1) SELECT * FROM v ORDER BY a";

        String result = modifier.injectRlsClauses(query, List.of("v.TENANT_ID IN ('T1')"));

        assertTrue(result.contains("(SELECT * FROM ORDERS WHERE x = 1)"),
                "the CTE stays unchanged: " + result);
        assertTrue(result.indexOf("v.TENANT_ID") > result.indexOf("SELECT * FROM v"),
                "the condition belongs to the query behind it: " + result);
        assertEquals("v.", modifier.tablePrefix(query));
    }

    @Test
    @DisplayName("EXPLAIN changes nothing about where the condition goes")
    void anExplainedQueryIsSeparatedLikeTheQueryItself() {
        // EXPLAIN is a leading word; the top-level FROM of the statement behind it stays the
        // top-level FROM.
        String query = "EXPLAIN SELECT a FROM ORDERS t WHERE t.st = 1 ORDER BY a";

        String result = modifier.injectRlsClauses(query, List.of(CONDITION));

        assertEquals("t.", modifier.tablePrefix(query));
        assertTrue(result.startsWith("EXPLAIN SELECT"), result);
        assertTrue(result.indexOf(CONDITION) > result.indexOf("t.st = 1"),
                "the condition belongs behind the existing condition: " + result);
        assertTrue(result.indexOf(CONDITION) < result.indexOf("ORDER BY"),
                "and before the sorting: " + result);
    }

    @Test
    @DisplayName("EXPLAIN of a CTE targets the outer query as well")
    void anExplainedCteTargetsTheOuterQuery() {
        String query = "EXPLAIN WITH v AS (SELECT * FROM ORDERS WHERE x = 1) SELECT * FROM v";

        assertEquals("v.", modifier.tablePrefix(query));
    }
}
