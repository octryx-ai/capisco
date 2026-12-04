package ai.octryx.capisco.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * A module reads through a bound data source and never writes, including statements that write while looking like reads.
 */
class ModuleReadGuardTest {

    private static void refuses(String sql) {
        assertThatThrownBy(() -> ModuleReadGuard.requireRead(sql, "demo-module.reader"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private static void allows(String sql) {
        assertThatCode(() -> ModuleReadGuard.requireRead(sql, "demo-module.reader"))
                .doesNotThrowAnyException();
    }

    @Nested
    @DisplayName("writes that arrive through the read path")
    class Hidden {

        @Test
        @DisplayName("INSERT ... RETURNING is a query to the driver and a write to the database")
        void insertReturning() {
            refuses("INSERT INTO items (name) VALUES (:name) RETURNING item_id");
        }

        @Test
        @DisplayName("a data-modifying CTE begins with WITH and still writes")
        void modifyingCte() {
            refuses("""
                WITH gone AS (DELETE FROM items WHERE item_id = :id RETURNING item_id)
                SELECT item_id FROM gone
                """);
        }

        @Test
        @DisplayName("an UPDATE hidden behind a second statement")
        void secondStatement() {
            refuses("SELECT 1; UPDATE items SET name = 'x'");
        }

        @Test
        @DisplayName("a comment does not make the verb disappear")
        void commentedOut() {
            refuses("/* harmless read */ INSERT INTO items (name) VALUES ('x') RETURNING item_id");
        }

        @Test
        @DisplayName("a line comment must not swallow the line below it")
        void lineCommentKeepsNewline() {
            refuses("SELECT 1 -- read only\nUNION ALL SELECT 2; DROP TABLE items");
        }
    }

    @Nested
    @DisplayName("reads the modules actually issue")
    class Reads {

        @Test
        @DisplayName("the join that carries the tenant, as the SPI documents it")
        void tenantCarryingJoin() {
            allows("""
                SELECT i.* FROM items g
                  JOIN items i ON i.group_id = g.group_id
                 WHERE g.group_id = :id
                """);
        }

        @Test
        @DisplayName("a read CTE is still a read")
        void readingCte() {
            allows("""
                WITH latest AS (SELECT group_id, MAX(version) v FROM items GROUP BY group_id)
                SELECT * FROM latest
                """);
        }

        @Test
        @DisplayName("a trailing semicolon is not a second statement")
        void trailingSemicolon() {
            allows("SELECT 1;");
        }

        @Test
        @DisplayName("a bracketed union")
        void bracketed() {
            allows("(SELECT 1) UNION ALL (SELECT 2)");
        }
    }

    @Nested
    @DisplayName("a verb that is only a value")
    class NotAVerb {

        @Test
        @DisplayName("'DELETE' as data must not be read as a verb")
        void literal() {
            allows("SELECT * FROM items WHERE action = 'DELETE'");
        }

        @Test
        @DisplayName("a quoted identifier may be called \"update\"")
        void quotedIdentifier() {
            allows("SELECT \"update\" FROM items");
        }

        @Test
        @DisplayName("a column called inserted_at is not INSERT")
        void wordBoundary() {
            allows("SELECT inserted_at, updated_at, deleted_at FROM items");
        }
    }

    @Test
    @DisplayName("the refusal names the data source and quotes the statement")
    void refusalIsActionable() {
        assertThatThrownBy(() ->
                ModuleReadGuard.requireRead("DELETE FROM items", "demo-module.reader"))
                .hasMessageContaining("demo-module.reader")
                .hasMessageContaining("DELETE FROM items");
    }

    @Test
    @DisplayName("an empty statement is refused rather than sent")
    void empty() {
        refuses("   ");
    }
}
