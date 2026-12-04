package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Audit finding 3a: the read-only barrier reads SQL with a tokenizer (single and double quotes, dollar quotes,
 * comments), so a quote inside a quoted name cannot hide a second statement.
 */
class ReadOnlyBarrierTest {

    @Test
    @DisplayName("A quote inside a quoted name cannot hide an UPDATE")
    void quotedNamesCannotHideASecondStatement() {
        String attack = "SELECT 1 AS \"a'\"; UPDATE users SET role='ADMIN' WHERE username='me'; SELECT 1 AS \"'\"";
        assertThrows(IllegalArgumentException.class, () -> QueryStatements.validate(attack));
        assertThrows(IllegalArgumentException.class, () -> QueryStatements.validate(attack, false));
        assertThrows(IllegalArgumentException.class, () -> QueryStatements.validate(attack, true));
    }

    @Test
    @DisplayName("SELECT INTO and data-modifying CTEs are refused")
    void selectIntoAndWritingCtes() {
        for (String sql : List.of(
                "SELECT * INTO TABLE stolen FROM users",
                "SELECT * INTO stolen FROM users",
                "WITH d AS (DELETE FROM users RETURNING *) SELECT * FROM d",
                "WITH u AS (UPDATE users SET role = 'ADMIN' RETURNING *) SELECT 1",
                "SELECT 1 INTO OUTFILE '/tmp/x'")) {
            assertThrows(IllegalArgumentException.class, () -> QueryStatements.validate(sql), sql);
        }
    }

    @Test
    @DisplayName("Dollar quotes, nested and executable comments and '#' cannot move statement bounds")
    void otherHidingPlaces() {
        for (String sql : List.of(
                "SELECT $$ ' $$; DELETE FROM users; SELECT ' x'",
                "SELECT $t$ unclosed",
                "SELECT 1 /* /* */ ' */ ; DELETE FROM users; -- '",
                "SELECT 1 /*!50000 ; DELETE FROM users */",
                "SELECT 1 # '\n; DELETE FROM users; -- '",
                "SELECT 'unclosed")) {
            assertThrows(IllegalArgumentException.class, () -> QueryStatements.validate(sql), sql);
        }
        // PostgreSQL ends the literal at 'a\', so the ; is code there; ClickHouse reads one literal
        String bounds = "SELECT 'a\\'; DELETE FROM users; --'";
        assertThrows(IllegalArgumentException.class, () -> QueryStatements.validate(bounds, false));
        assertEquals(DatasetQueryService.StatementKind.READ, QueryStatements.validate(bounds, true));
        assertThrows(IllegalArgumentException.class, () -> QueryStatements.validate(bounds), "unknown dialect: both");
    }

    @Test
    @DisplayName("Ordinary reads still pass, keywords in strings, names and comments included")
    void ordinaryReadsPass() {
        for (String sql : List.of(
                "SELECT 'it''s', \"col;x\" FROM t;",
                "SELECT \"update\", 'DELETE' FROM t -- DROP TABLE x",
                "WITH a AS (SELECT 1 AS x) SELECT * FROM a",
                "SELECT $$ ; DELETE $$ AS text",
                "SELECT * FROM t WHERE c LIKE '%x%' ORDER BY 1 LIMIT 10")) {
            assertEquals(DatasetQueryService.StatementKind.READ, QueryStatements.validate(sql, false), sql);
        }
        assertEquals(DatasetQueryService.StatementKind.READ, QueryStatements.validate("SELECT 'it\\'s' FROM t", true));
        assertEquals(DatasetQueryService.StatementKind.EXPLAIN, QueryStatements.validate("EXPLAIN ANALYZE SELECT 1"));
    }
}
