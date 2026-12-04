package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The tenant condition has to land on the right table. This is the part where a tenant separation
 * fails in practice: the condition is appended, the database refuses it, and in the end someone
 * switches the separation off again.
 */
class TenantFilterTest {

    private final SQLQueryModifier modifier = new SQLQueryModifier();

    @Test
    @DisplayName("A join of several tables with the same column uses the alias of the first table")
    void theJoinNeedsTheAlias() {
        // The main orders query: both tables carry the tenant column.
        // Without an alias Postgres answers with "column reference is
        // ambiguous" - the query fails.
        String query = "SELECT o.STATUS FROM ORDERS o"
                + " LEFT JOIN CUSTOMERS ci ON o.CUSTOMER_ID = ci.CUSTOMER_ID"
                + " AND o.TENANT_ID = ci.TENANT_ID ORDER BY o.CREATED_AT DESC";

        assertEquals("o.", modifier.tablePrefix(query));
    }

    @Test
    @DisplayName("A table without an alias uses the table name as the prefix")
    void withoutAnAliasTheTableNameCounts() {
        assertEquals("ORDERS.", modifier.tablePrefix("SELECT * FROM ORDERS WHERE STATUS = 1"));
    }

    @Test
    @DisplayName("What follows FROM is a keyword, not an alias")
    void aKeywordIsNotAnAlias() {
        // "FROM ORDERS WHERE ..." - WHERE must not pass as an alias, otherwise
        // "WHERE.TENANT_ID" would come out of it.
        assertEquals("ORDERS.", modifier.tablePrefix("SELECT * FROM ORDERS WHERE x = 1"));
        assertEquals("ORDERS.", modifier.tablePrefix("SELECT * FROM ORDERS ORDER BY x"));
        assertEquals("ORDERS.", modifier.tablePrefix("SELECT * FROM ORDERS LEFT JOIN Y ON 1=1"));
    }

    @Test
    @DisplayName("A subquery in the FROM uses its alias")
    void aSubqueryUsesItsAlias() {
        // Statistics pages have this shape: SELECT * FROM ( WITH ... ) AS t
        String query = "SELECT * FROM ( SELECT run_revision, tenant_id FROM demo.order_stats_ ) AS t"
                + " WHERE RUN_REVISION = 1";

        assertEquals("t.", modifier.tablePrefix(query));
    }

    @Test
    @DisplayName("The condition lands before ORDER BY, not behind it")
    void theConditionComesBeforeTheOrderBy() {
        String query = "SELECT o.STATUS FROM ORDERS o ORDER BY o.CREATED_AT DESC";
        String condition = modifier.tablePrefix(query) + "TENANT_ID IN ('T1', 'T2')";

        String result = modifier.injectRlsClauses(query, List.of(condition));

        assertTrue(result.indexOf("TENANT_ID IN") < result.indexOf("ORDER BY"),
                "the condition has to sit before ORDER BY: " + result);
        assertTrue(result.contains("o.TENANT_ID IN ('T1', 'T2')"), result);
    }

    @Test
    @DisplayName("An existing WHERE is kept and extended")
    void anExistingWhereIsExtended() {
        String query = "SELECT * FROM ORDERS o WHERE o.STATUS = 1";
        String condition = modifier.tablePrefix(query) + "TENANT_ID IN ('T1')";

        String result = modifier.injectRlsClauses(query, List.of(condition));

        assertTrue(result.contains("o.STATUS = 1"), result);
        assertTrue(result.contains("o.TENANT_ID IN ('T1')"), result);
    }

    @Test
    @DisplayName("A lake query (catalog.schema.table, FILTER (WHERE ...) in the select list) gets the condition in its top-level WHERE")
    void theLakeQueryKeepsItsTenantCondition() {
        // Shape of a dashboard query on Trino delta.demo.events:
        // the WHERE inside FILTER (...) is not the statement's WHERE.
        String query = "SELECT count(*) FILTER (WHERE t.status = 1) AS alert_n FROM delta.demo.events t"
                + " WHERE t.day BETWEEN DATE '2026-09-25' AND DATE '2026-10-06'"
                + " AND (NULL IS NULL OR t.action_code = 0)"
                + " GROUP BY 1 ORDER BY 1";
        assertEquals("t.", modifier.tablePrefix(query));

        String result = modifier.injectRlsClauses(query, List.of("t.tenant_id IN ('7')"));

        int where = result.indexOf(" WHERE ( t.day");
        int cond = result.indexOf("t.tenant_id IN ('7')");
        assertTrue(where > 0 && cond > where && cond < result.indexOf("GROUP BY"),
                "the condition belongs to the top-level WHERE, before GROUP BY: " + result);
        assertTrue(result.contains("FILTER (WHERE t.status = 1)"), result);
    }

    @Test
    @DisplayName("An OR in the query's own WHERE cannot widen the tenant condition")
    void anOrInTheOwnWhereStaysInside() {
        // Appended bare, "WHERE t.x = 1 OR 1 = 1 AND (tenant)" would bind as "t.x = 1 OR (1 = 1 AND tenant)".
        // The own WHERE is therefore bracketed before the tenant condition joins it.
        String result = modifier.injectRlsClauses("SELECT * FROM events t WHERE t.x = 1 OR 1 = 1 ORDER BY t.x",
                List.of("t.tenant_id IN ('T2')"));

        assertTrue(result.replaceAll("\\s+", " ").contains("WHERE ( t.x = 1 OR 1 = 1 ) AND (t.tenant_id IN ('T2')) ORDER BY"), result);
    }
}
