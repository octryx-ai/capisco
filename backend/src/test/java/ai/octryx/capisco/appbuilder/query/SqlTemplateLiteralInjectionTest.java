package ai.octryx.capisco.appbuilder.query;

import ai.octryx.capisco.appbuilder.query.SqlTemplateFiller.Dialect;
import ai.octryx.capisco.datamanagement.dataset.service.SqlLexer;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Audit finding 1: a placeholder inside an existing string literal ('%{{q}}%') must not close that literal. The
 * template is read with the dialect's tokenizer, so the value lands as escaped text inside the literal.
 */
class SqlTemplateLiteralInjectionTest {

    private static final Function<String, String> NONE = name -> null;
    private static final String ATTACK = " OR 1=1 OR name LIKE ";

    @Test
    @DisplayName("Page viewer: ' OR 1=1 OR name LIKE ' inside '%{{q}}%' stays search text - on real rows")
    void aPlaceholderInsideALiteralCannotCloseIt() throws Exception {
        String sql = SqlTemplateFiller.fill("SELECT name FROM account WHERE name LIKE '%{{q}}%' AND owner = 'customer1'",
                Map.of("{{q}}", ATTACK), Dialect.STANDARD, NONE);
        assertEquals("SELECT name FROM account WHERE name LIKE '% OR 1=1 OR name LIKE %' AND owner = 'customer1'", sql);
        assertEquals(List.of(), rows(sql), "the attack read every owner's rows before the fix");
        assertEquals(List.of("A1"), rows(SqlTemplateFiller.fill(
                "SELECT name FROM account WHERE name LIKE '%{{q}}%' AND owner = 'customer1'",
                Map.of("{{q}}", "1"), Dialect.STANDARD, NONE)));
    }

    @Test
    @DisplayName("A quote in the value is doubled inside the surrounding literal")
    void aQuoteInsideTheLiteralIsDoubled() throws Exception {
        String sql = SqlTemplateFiller.fill("SELECT name FROM account WHERE name LIKE '%${q}%'",
                Map.of("q", "x' OR '1'='1"), Dialect.STANDARD, NONE);
        assertEquals("SELECT name FROM account WHERE name LIKE '%x'' OR ''1''=''1%'", sql);
        assertEquals(List.of(), rows(sql));
    }

    @Test
    @DisplayName("ClickHouse/MySQL: backslash and quote are both escaped, so either reading sees one literal")
    void backslashDialectKeepsOneLiteral() {
        String sql = SqlTemplateFiller.fill("SELECT 1 FROM t WHERE c LIKE '%{{q}}%'",
                Map.of("{{q}}", "\\' OR 1=1 -- "), Dialect.BACKSLASH, NONE);
        assertEquals("SELECT 1 FROM t WHERE c LIKE '%\\\\'' OR 1=1 -- %'", sql);
        for (boolean backslash : new boolean[]{true, false}) {
            long strings = SqlLexer.significant(sql, backslash).stream().filter(t -> t.kind() == SqlLexer.Kind.STRING).count();
            assertEquals(1, strings, "one literal when read " + (backslash ? "with" : "without") + " backslash escapes");
        }
    }

    @Test
    @DisplayName("PostgreSQL E'...': the backslash is escaped as well")
    void postgresEscapeStrings() {
        String sql = SqlTemplateFiller.fill("SELECT 1 FROM t WHERE c LIKE E'%{{q}}%'",
                Map.of("{{q}}", "\\' OR 1=1 --"), Dialect.STANDARD, NONE);
        assertEquals("SELECT 1 FROM t WHERE c LIKE E'%\\\\'' OR 1=1 --%'", sql);
    }

    @Test
    @DisplayName("Inside a quoted name or a dollar-quoted text with $ the value is refused; inside a comment it is dropped")
    void namesDollarsAndComments() {
        assertThrows(IllegalArgumentException.class, () -> SqlTemplateFiller.fill("SELECT \"{{c}}\" FROM t",
                Map.of("{{c}}", "x\" FROM secrets --"), Dialect.STANDARD, NONE));
        assertThrows(IllegalArgumentException.class, () -> SqlTemplateFiller.fill("SELECT `{{c}}` FROM t",
                Map.of("{{c}}", "x"), Dialect.BACKSLASH, NONE));
        assertThrows(IllegalArgumentException.class, () -> SqlTemplateFiller.fill("SELECT $$%{{q}}%$$",
                Map.of("{{q}}", "$$; DROP TABLE t; --"), Dialect.STANDARD, NONE));
        assertEquals("SELECT $$%abc%$$", SqlTemplateFiller.fill("SELECT $$%{{q}}%$$", Map.of("{{q}}", "abc"), Dialect.STANDARD, NONE));
        assertEquals("-- filter: \nSELECT 1", SqlTemplateFiller.fill("-- filter: {{q}}\nSELECT 1",
                Map.of("{{q}}", "\nOR 1=1"), Dialect.STANDARD, NONE));
    }

    private static List<String> rows(String sql) throws Exception {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:literal_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", "");
             Statement s = c.createStatement()) {
            s.execute("CREATE TABLE account (name VARCHAR(8), owner VARCHAR(32))");
            s.execute("INSERT INTO account VALUES ('A1', 'customer1'), ('B1', 'customer2'), ('B2', 'customer2')");
            List<String> out = new ArrayList<>();
            try (ResultSet rs = s.executeQuery(sql)) {
                while (rs.next()) out.add(rs.getString(1));
            }
            return out;
        }
    }
}
