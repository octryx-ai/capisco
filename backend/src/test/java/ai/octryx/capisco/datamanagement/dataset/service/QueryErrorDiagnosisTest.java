package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.service.QueryErrorDiagnosis.Kind;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.sql.SQLException;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A rejected query has to tell the page author what is wrong. All inputs are made up: replayed
 * SQLSTATE values and message texts as a database delivers them.
 */
class QueryErrorDiagnosisTest {

    // -------------------------------------------------------- the three cases

    @Test
    @DisplayName("Unknown column: kind, identifier and key are settled")
    void anUnknownColumn() {
        QueryErrorDiagnosis d = interpret("42703", "ERROR: column \"device_id\" does not exist");

        assertEquals(Kind.UNKNOWN_COLUMN, d.kind());
        assertEquals("device_id", d.identifier());
        assertEquals("dataset.query.error.unknown_column", d.i18nKey());
        assertTrue(d.message().contains("device_id"), d.message());
    }

    @Test
    @DisplayName("Ambiguous column: the text names the way out (a table alias)")
    void anAmbiguousColumn() {
        QueryErrorDiagnosis d = interpret("42702", "ERROR: column reference \"eventid\" is ambiguous");

        assertEquals(Kind.AMBIGUOUS_COLUMN, d.kind());
        assertEquals("eventid", d.identifier());
        assertEquals("dataset.query.error.ambiguous_column", d.i18nKey());
        assertTrue(d.message().contains("e.eventid"), "the hint about the alias is missing: " + d.message());
    }

    @Test
    @DisplayName("Unfilled template: a syntax error including the position")
    void syntaxError() {
        QueryErrorDiagnosis d = interpret("42601", "ERROR: syntax error at or near \"table\"");

        assertEquals(Kind.SYNTAX, d.kind());
        assertEquals("table", d.identifier());
        assertEquals("dataset.query.error.syntax", d.i18nKey());
    }

    // --------------------------------------------------------------- more

    @Test
    @DisplayName("Unknown table")
    void anUnknownTable() {
        QueryErrorDiagnosis d = interpret("42P01", "ERROR: relation \"order_events\" does not exist");

        assertEquals(Kind.UNKNOWN_TABLE, d.kind());
        assertEquals("order_events", d.identifier());
    }

    @Test
    @DisplayName("Unknown function")
    void anUnknownFunction() {
        QueryErrorDiagnosis d = interpret("42883", "ERROR: function yearof(timestamp) does not exist");

        assertEquals(Kind.UNKNOWN_FUNCTION, d.kind());
        assertEquals("yearof", d.identifier());
    }

    @Test
    @DisplayName("A query error with unknown wording stays a diagnosis - without an identifier")
    void anUnknownWording() {
        QueryErrorDiagnosis d = interpret("42501", "ERREUR: droit refuse pour la table x");

        assertEquals(Kind.REJECTED, d.kind());
        assertEquals(null, d.identifier());
        assertEquals("dataset.query.error.rejected", d.i18nKey());
        assertTrue(d.databaseMessage().contains("droit refuse"),
                "the sentence from the database has to be kept");
    }

    // ------------------------------------------------- what is NOT a diagnosis

    @Test
    @DisplayName("A connection error is NOT a query error - that stays a server error")
    void connectionError() {
        // Class 08: connection exception. The query is innocent of that.
        assertEquals(Optional.empty(),
                QueryErrorDiagnosis.interpret(new SQLException("connection refused", "08001")));
    }

    @Test
    @DisplayName("Without an SQLSTATE there is no diagnosis")
    void withoutASqlState() {
        assertEquals(Optional.empty(), QueryErrorDiagnosis.interpret(new RuntimeException("irgendwas")));
        assertEquals(Optional.empty(), QueryErrorDiagnosis.interpret(new SQLException("broken", (String) null)));
    }

    @Test
    @DisplayName("The diagnosis is found deep in the cause chain as well")
    void fromTheChain() {
        // This is how it arrives at runtime: a JDBC exception, translated by
        // Spring, wrapped once more by the service.
        Throwable chain = new RuntimeException("Query execution failed: bad SQL grammar",
                new IllegalStateException("PreparedStatementCallback",
                        new SQLException("ERROR: column \"foo\" does not exist", "42703")));

        QueryErrorDiagnosis d = QueryErrorDiagnosis.interpret(chain).orElseThrow();
        assertEquals(Kind.UNKNOWN_COLUMN, d.kind());
        assertEquals("foo", d.identifier());
    }

    @Test
    @DisplayName("A cause chain running in a circle does not make the interpretation hang")
    void cycle() {
        // Java only forbids an exception being its own cause - a ring of two is
        // allowed and would make a naive loop run forever.
        Throwable a = new RuntimeException("aussen");
        Throwable b = new RuntimeException("innen");
        a.initCause(b);
        b.initCause(a);

        assertEquals(Optional.empty(), QueryErrorDiagnosis.interpret(a));
    }

    // ---------------------------------------------------------------- Helpers

    private static QueryErrorDiagnosis interpret(String sqlState, String message) {
        return QueryErrorDiagnosis.interpret(new SQLException(message, sqlState)).orElseThrow(
                () -> new AssertionError("No diagnosis for SQLSTATE " + sqlState));
    }
}
