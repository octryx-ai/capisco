package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.appbuilder.query.SqlTemplateFiller.Dialect;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A workflow input written into the statement text (${input.x}) stays a value, even when it looks quoted. */
class WorkflowSqlValueTest {

    private final DataQueryNodeService node = new DataQueryNodeService();

    @Test
    @DisplayName("A value that looks quoted is escaped like any other")
    void aQuotedLookingValueIsEscaped() {
        String sql = node.interpolateSql("SELECT * FROM t WHERE id = ${input.id}",
                Map.of("input", Map.of("id", "'x' OR 1=1 OR 'y'")), Dialect.STANDARD);
        assertEquals("SELECT * FROM t WHERE id = '''x'' OR 1=1 OR ''y'''", sql);
    }

    @Test
    @DisplayName("ClickHouse: a quote or backslash goes in as hex")
    void aBackslashCannotCloseTheLiteral() {
        String sql = node.interpolateSql("SELECT * FROM t WHERE id = '${input.id}'",
                Map.of("input", Map.of("id", "x\\' OR 1=1 --")), Dialect.BACKSLASH);
        assertEquals("SELECT * FROM t WHERE id = unhex('785C27204F5220313D31202D2D')", sql);
    }

    @Test
    @DisplayName("Numbers stay numbers")
    void numbersStayNumbers() {
        assertEquals("LIMIT 25", node.interpolateSql("LIMIT ${input.n}", Map.of("input", Map.of("n", 25)), Dialect.BACKSLASH));
    }

    @Test
    @DisplayName("Workflow node: '%${input.q}%' gets the same treatment (DataQueryNodeService)")
    void workflowPlaceholderInsideALiteral() {
        String sql = node.interpolateSql("SELECT name FROM account WHERE name LIKE '%${input.q}%'",
                Map.of("input", Map.of("q", " OR 1=1 OR name LIKE ")), Dialect.STANDARD);
        assertEquals("SELECT name FROM account WHERE name LIKE '% OR 1=1 OR name LIKE %'", sql);
        String ch = node.interpolateSql("SELECT 1 FROM t WHERE c LIKE '%${input.q}%'",
                Map.of("input", Map.of("q", "\\' OR 1=1 --")), Dialect.BACKSLASH);
        assertTrue(ch.endsWith("'%\\\\'' OR 1=1 --%'"), ch);
        assertThrows(IllegalArgumentException.class, () -> node.interpolateSql("SELECT \"${input.q}\" FROM t",
                Map.of("input", Map.of("q", "x")), Dialect.STANDARD));
    }

}
