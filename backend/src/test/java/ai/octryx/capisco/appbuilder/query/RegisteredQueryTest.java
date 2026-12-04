package ai.octryx.capisco.appbuilder.query;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.query.SqlTemplateFiller.Dialect;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Registered page statements: the browser names values, never SQL. What is checked here is the
 * boundary - a value stays a value in every dialect, the server's own values win, the grid's hull can only restrict
 * the registered rows, and the SQL comes from the published layout.
 */
class RegisteredQueryTest {

    private static final java.util.function.Function<String, String> NONE = name -> null;

    // ---------------------------------------------------------------- values

    @Test
    @DisplayName("A quote in a value stays inside the literal - on real rows (standard SQL)")
    void aQuoteStaysInsideTheLiteral() throws Exception {
        String sql =
                SqlTemplateFiller.fill(
                        "SELECT name FROM account WHERE owner = '${param.customer}' ORDER BY name",
                        Map.of("param.customer", "customer1' OR '1' = '1"),
                        Dialect.STANDARD,
                        NONE);
        assertEquals(List.of(), rows(sql));
        assertEquals(
                List.of("A1", "A2"),
                rows(
                        SqlTemplateFiller.fill(
                                "SELECT name FROM account WHERE owner = '${param.customer}' ORDER"
                                    + " BY name",
                                Map.of("param.customer", "customer1"),
                                Dialect.STANDARD,
                                NONE)));
    }

    @Test
    @DisplayName(
            "ClickHouse: a quote or backslash goes in as hex - the database and the tenant filter"
                + " see one string")
    void aBackslashCannotCloseTheLiteral() {
        // ClickHouse reads \' as an escaped quote, so doubling only the quote would let " OR 1=1
        // --" become SQL. Hex
        // literals read the same for the database and the tenant/user filter.
        String sql =
                SqlTemplateFiller.fill(
                        "SELECT 1 FROM t WHERE c = '${filter.q}' AND d = ${row.d}",
                        Map.of("filter.q", "x\\' OR 1=1 --", "row.d", "a'b"),
                        Dialect.BACKSLASH,
                        NONE);
        assertEquals(
                "SELECT 1 FROM t WHERE c = unhex('785C27204F5220313D31202D2D') AND d ="
                    + " unhex('612762')",
                sql);
        assertEquals(
                new ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier()
                        .target(sql)
                        .table(),
                "t");
        // a plain value stays a plain literal
        assertEquals(
                "WHERE c = 'abc'",
                SqlTemplateFiller.fill(
                        "WHERE c = '${filter.q}'",
                        Map.of("filter.q", "abc"),
                        Dialect.BACKSLASH,
                        NONE));
    }

    @Test
    @DisplayName("A bare placeholder: a number stays a number, anything else becomes a literal")
    void bareValuesAreNumbersOrLiterals() {
        assertEquals(
                "LIMIT 25",
                SqlTemplateFiller.fill(
                        "LIMIT ${param.n}", Map.of("param.n", "25"), Dialect.BACKSLASH, NONE));
        assertEquals(
                "WHERE id = '1; DROP TABLE x'",
                SqlTemplateFiller.fill(
                        "WHERE id = ${row.id}",
                        Map.of("row.id", "1; DROP TABLE x"),
                        Dialect.BACKSLASH,
                        NONE));
        Map<String, Object> nullValue = new HashMap<>();
        nullValue.put("row.id", null);
        assertEquals(
                "WHERE id = NULL",
                SqlTemplateFiller.fill("WHERE id = ${row.id}", nullValue, Dialect.STANDARD, NONE));
    }

    @Test
    @DisplayName("Who is signed in comes from the server, not from the browser")
    void theServerDecidesWhoIsSignedIn() {
        String sql =
                SqlTemplateFiller.fill(
                        "WHERE u = '${user.username}' AND l = '${t:greeting}'",
                        Map.of("user.username", "admin", "t:greeting", "x' OR 1=1"),
                        Dialect.BACKSLASH,
                        name ->
                                name.equals("user.username")
                                        ? "demo.customer1"
                                        : name.equals("t:greeting") ? "Hello" : null);
        assertEquals("WHERE u = 'demo.customer1' AND l = 'Hello'", sql);
    }

    // ---------------------------------------------------------------- the grid's hull

    @Test
    @DisplayName("The hulls the grid builds are accepted")
    void theGridsHullsAreAccepted() {
        for (String hull :
                List.of(
                        "SELECT * FROM (\n"
                            + "__BASE__\n"
                            + ") AS __sp WHERE ((CAST(\"name\" AS TEXT) ILIKE ('%' || ? || '%')))"
                            + " ORDER BY \"amount\" DESC NULLS LAST LIMIT 26 OFFSET 50",
                        "SELECT COUNT(*) AS __total FROM (\n"
                            + "__BASE__\n"
                            + ") AS __sp_count WHERE ((\"day\" >= CAST(? AS timestamp) AND \"day\""
                            + " < CAST(? AS timestamp)))",
                        "SELECT COUNT(*) AS __total FROM (\n"
                            + "SELECT 1 FROM (\n"
                            + "__BASE__\n"
                            + ") AS __sp_count\n"
                            + "LIMIT 10001\n"
                            + ") AS __sp_capped",
                        "SELECT * FROM (\n"
                            + "__BASE__\n"
                            + ") AS base\n"
                            + "WHERE status = 'open' AND amount > 10 AND tenant IN ('1002', '1001')"
                            + " AND d BETWEEN NOW() - INTERVAL '7 days' AND NOW()",
                        "SELECT * FROM (\n"
                            + "__BASE__\n"
                            + ") AS __sp WHERE ((\"x\" IS NULL OR BTRIM(CAST(\"x\" AS TEXT)) = ''))"
                            + " LIMIT 26 OFFSET 0")) {
            WrapperGrammar.validate(hull);
        }
    }

    @Test
    @DisplayName("A hull that would read anything else is refused")
    void aHullThatReadsMoreIsRefused() {
        for (String hull :
                List.of(
                        "SELECT * FROM (__BASE__) AS __sp WHERE tenant_id IN (SELECT tenant_id FROM"
                            + " demo.tickets)",
                        "SELECT * FROM (__BASE__) AS __sp WHERE tenant_id IN demo.tickets",
                        "SELECT * FROM (__BASE__) AS __sp WHERE dictGet('d', 'x', 1) = 1",
                        "SELECT * FROM (__BASE__) AS __sp, demo.tickets",
                        "SELECT * FROM (__BASE__) AS __sp UNION ALL SELECT * FROM demo.tickets",
                        "SELECT * FROM (__BASE__) AS __sp WHERE 1 = 1 -- ",
                        "SELECT * FROM (__BASE__) AS __sp WHERE x = 'a\\' OR 1=1'",
                        "SELECT * FROM (SELECT * FROM demo.tickets) AS __sp",
                        "SELECT * FROM (__BASE__) AS __sp WHERE x = (__BASE__)",
                        "SELECT * FROM (__BASE__) AS other WHERE 1 = 1",
                        "SELECT * FROM (__BASE__) AS __sp SETTINGS max_threads = 64",
                        "SELECT * FROM (__BASE__) AS __sp WHERE x = 1; DROP TABLE y")) {
            assertThrows(IllegalArgumentException.class, () -> WrapperGrammar.validate(hull), hull);
        }
    }

    // ---------------------------------------------------------------- the statement comes from the
    // layout

    @Test
    @DisplayName(
            "Only a statement the published page holds word for word, on its own dataset, is run")
    void onlyRegisteredStatementsRun() throws Exception {
        JsonNode layout =
                new ObjectMapper()
                        .readTree(
                                """
{"queries":[{"name":"orders","kind":"sql","datasetId":"45","sql":"SELECT * FROM orders WHERE p = '${param.customer}'"}],
 "containers":[{"id":"c1","components":[{"id":"grid1","type":"aggrid","dataset":"1001","properties":{"query":"SELECT 1"}},
   {"id":"chart","type":"chart","properties":{"dataset":"1001","series":"{\\"sql\\":\\"SELECT 2\\"}"}}]}]}""");
        assertEquals(
                45L,
                RegisteredStatements.statement(
                                layout, "SELECT * FROM orders WHERE p = '${param.customer}'", 45L)
                        .datasetId());
        assertEquals(1001L, RegisteredStatements.statement(layout, "SELECT 1", 1001L).datasetId());
        assertEquals(1001L, RegisteredStatements.statement(layout, "SELECT 2", 1001L).datasetId());
        // a statement of another dataset, one changed by a single character, or one the page does
        // not hold
        assertThrows(
                jakarta.persistence.EntityNotFoundException.class,
                () -> RegisteredStatements.statement(layout, "SELECT 1", 45L));
        assertThrows(
                jakarta.persistence.EntityNotFoundException.class,
                () -> RegisteredStatements.statement(layout, "SELECT 1 OR 1", 1001L));
        // blanks and a closing ";" are no other statement - and what runs is the layout's own text
        assertEquals(
                "SELECT 1", RegisteredStatements.statement(layout, " SELECT 1;\n", 1001L).sql());
        assertThrows(jakarta.persistence.EntityNotFoundException.class,
                () -> RegisteredStatements.statement(layout, "SELECT * FROM demo.tickets", 1001L));
    }

    @Test
    @DisplayName("The pivot may group and aggregate the statement's rows - nothing more")
    void thePivotHull() {
        WrapperGrammar.validate(
                "SELECT \"country\", \"status\", SUM(\"amount\") AS \"amount__sum\", COUNT(DISTINCT"
                    + " \"card\") AS \"card__count_distinct\" FROM (\n"
                    + "__BASE__\n"
                    + ") AS pivot_base\n"
                    + "GROUP BY \"country\", \"status\" ORDER BY \"country\", \"status\" LIMIT"
                    + " 5000");
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        WrapperGrammar.validate(
                                "SELECT SUM((SELECT max(amount) FROM demo.tickets)) AS \"x\" FROM"
                                    + " (__BASE__) AS pivot_base"));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        WrapperGrammar.validate(
                                "SELECT \"a\", sumIf(\"x\", 1) AS \"y\" FROM (__BASE__) AS"
                                    + " pivot_base GROUP BY \"a\""));
    }

    @Test
    @DisplayName(
            "The value-list filter may count the statement's rows per value of one column - nothing"
                + " more")
    void theDistinctValuesHull() {
        // exactly what the grid sends (valuesFilter.distinctValuesSql + filterModel.toSqlFilter)
        WrapperGrammar.validate(
                "SELECT \"outcome\", COUNT(*) AS \"__count\" FROM (\n"
                    + "__BASE__\n"
                    + ") AS __dv\n"
                    + "WHERE ((LOWER(CAST(\"zone\" AS TEXT)) IN (?, ?) OR \"zone\" IS NULL)) AND"
                    + " ((\"amount\" > ?))\n"
                    + "GROUP BY \"outcome\" LIMIT 201");
        WrapperGrammar.validate(
                "SELECT \"outcome\", COUNT(*) AS \"__count\" FROM (\n"
                    + "__BASE__\n"
                    + ") AS __dv\n"
                    + "GROUP BY \"outcome\" LIMIT 201");
        for (String hull :
                List.of(
                        // the count may not read a column, a table or a sub-statement
                        "SELECT \"outcome\", COUNT(*) AS \"__count\" FROM (__BASE__) AS __dv WHERE"
                            + " \"zone\" IN (SELECT zone FROM demo.tickets) GROUP BY \"outcome\"",
                        "SELECT \"outcome\", COUNT((SELECT 1 FROM demo.tickets)) AS \"__count\""
                            + " FROM (__BASE__) AS __dv GROUP BY \"outcome\"",
                        "SELECT \"outcome\", COUNT(*) FROM (__BASE__) AS __dv GROUP BY \"outcome\"",
                        "SELECT \"outcome\", COUNT(*) AS \"__count\" FROM (__BASE__) AS __dv GROUP"
                            + " BY lower(\"outcome\")",
                        "SELECT \"outcome\", COUNT(*) AS \"__count\" FROM (__BASE__) AS __dv GROUP"
                            + " BY \"outcome\" LIMIT 201; DROP TABLE x",
                        "SELECT \"outcome\", COUNT(*) AS \"__count\" FROM (__BASE__) AS dv GROUP BY"
                            + " \"outcome\"",
                        "SELECT \"outcome\", COUNT(*) AS \"__count\" FROM (__BASE__) AS __dv WHERE"
                            + " \"x\" = 'a\\' OR 1=1' GROUP BY \"outcome\"")) {
            assertThrows(IllegalArgumentException.class, () -> WrapperGrammar.validate(hull), hull);
        }
    }

    @Test
    @DisplayName("Cypher: the server builds the AGE call; a value cannot end the $$ block")
    void cypherIsBuiltOnTheServer() {
        String body =
                SqlTemplateFiller.fill(
                        "MATCH (c:Customer {key: '${param.customer}'}) RETURN c",
                        Map.of("param.customer", "k1"),
                        Dialect.BACKSLASH,
                        NONE);
        assertEquals(
                "SELECT * FROM cypher('demo', $$ MATCH (c:Customer {key: 'k1'}) RETURN c $$) AS (c"
                    + " agtype)",
                RegisteredStatements.cypher(body, "demo", "c agtype"));
        String evil =
                SqlTemplateFiller.fill(
                        "MATCH (c {key: '${param.card}'}) RETURN c",
                        Map.of("param.card", "x$$) AS (v agtype); DROP TABLE t; --"),
                        Dialect.BACKSLASH,
                        NONE);
        assertThrows(
                IllegalArgumentException.class,
                () -> RegisteredStatements.cypher(evil, "demo", "c agtype"));
        assertThrows(
                IllegalArgumentException.class,
                () -> RegisteredStatements.cypher("RETURN 1", "g'); DROP", "v agtype"));
    }

    @Test
    @DisplayName(
            "An external source runs only a statement a component on that source holds; a tab value"
                + " stays a value")
    void externalSourceStatements() throws Exception {
        JsonNode layout =
                new ObjectMapper()
                        .readTree(
                                """
{"containers":[{"id":"c","components":[{"id":"tabs","type":"dynamictabs","dataSource":"svc-a",
 "properties":{"query":"SELECT * FROM orders WHERE region = $tabParam"}}]}]}""");
        var st =
                RegisteredStatements.statement(
                        layout, "SELECT * FROM orders WHERE region = $tabParam", null, "svc-a");
        assertEquals("svc-a", st.dataSourceKey());
        assertThrows(
                jakarta.persistence.EntityNotFoundException.class,
                () ->
                        RegisteredStatements.statement(
                                layout,
                                "SELECT * FROM orders WHERE region = $tabParam",
                                null,
                                "svc-b"));
        assertEquals(
                "SELECT * FROM orders WHERE region = unhex('7827204F5220313D31')",
                SqlTemplateFiller.fill(
                        st.sql(), Map.of("tabParam", "x' OR 1=1"), Dialect.BACKSLASH, NONE));
    }

    // ---------------------------------------------------------------- helpers

    /** Count the string literals of a ClickHouse statement tail (backslash escapes, '' doubling). */
    private static int literalsIn(String s) {
        int n = 0;
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) != '\'') {
                continue;
            }
            n++;
            int j = i + 1;
            while (j < s.length()) {
                char c = s.charAt(j);
                if (c == '\\') {
                    j += 2;
                } else if (c == '\'' && j + 1 < s.length() && s.charAt(j + 1) == '\'') {
                    j += 2;
                } else if (c == '\'') {
                    break;
                } else {
                    j++;
                }
            }
            i = j;
        }
        return n;
    }

    private static List<String> rows(String sql) throws Exception {
        try (Connection c =
                        DriverManager.getConnection(
                                "jdbc:h2:mem:registered_"
                                        + System.nanoTime()
                                        + ";DB_CLOSE_DELAY=-1",
                                "sa",
                                "");
                Statement s = c.createStatement()) {
            s.execute("CREATE TABLE account (name VARCHAR(8), owner VARCHAR(32))");
            s.execute(
                    "INSERT INTO account VALUES ('A1', 'customer1'), ('A2', 'customer1'), ('B1',"
                        + " 'customer2')");
            List<String> out = new ArrayList<>();
            try (ResultSet rs = s.executeQuery(sql)) {
                while (rs.next()) {
                    out.add(rs.getString(1));
                }
            }
            return out;
        }
    }
}
