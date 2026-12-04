package ai.octryx.capisco.datamanagement.dataset.service;
import org.junit.jupiter.api.Test;
import org.springframework.dao.QueryTimeoutException;
import java.sql.SQLException;
import java.sql.SQLTimeoutException;
import static org.junit.jupiter.api.Assertions.*;
class QueryInterruptionExceptionTest {
 @Test void spentBudgetIsTimeout() {
        var cause =
                new RuntimeException(
                        new QueryTimeoutException(
                                "wrapper", new SQLException("not parsed", "57014")));
  var d=QueryInterruptionException.diagnose(cause,30000,30020).orElseThrow();
  assertEquals(QueryInterruptionException.Code.QUERY_TIMEOUT,d.code());assertEquals(30000,d.budgetMs());
        assertFalse(d.message().contains("wrapper"));
 }
 @Test void earlyPostgresCancellationIsNotTimeoutEvenWithSpringTimeoutWrapper() {
        var d =
                QueryInterruptionException.diagnose(
                                new QueryTimeoutException(
                                        "driver message irrelevant",
                                        new SQLException("different-language-text", "57014")),
                                30000,
                                120)
                        .orElseThrow();
  assertEquals(QueryInterruptionException.Code.QUERY_CANCELLED,d.code());
        assertFalse(d.message().contains("user"));
 }
 @Test void unknownBudget57014RemainsNeutralAndExplicitTimeoutTypesAreHandled() {
        assertEquals(
                QueryInterruptionException.Code.QUERY_CANCELLED,
                QueryInterruptionException.diagnose(
                                new SQLException("timeout word ignored", "57014"), 0, 35000)
                        .orElseThrow()
                        .code());
        assertEquals(
                QueryInterruptionException.Code.QUERY_TIMEOUT,
                QueryInterruptionException.diagnose(new SQLTimeoutException("anything"), 0, 1)
                        .orElseThrow()
                        .code());
        assertEquals(
                QueryInterruptionException.Code.QUERY_TIMEOUT,
                QueryInterruptionException.diagnose(new QueryTimeoutException("anything"), 0, 1)
                        .orElseThrow()
                        .code());
 }
 @Test void syntaxAndConnectionsRemainOutsideInterruptionMapping() {
        assertTrue(
                QueryInterruptionException.diagnose(
                                new SQLException(
                                        "canceling statement due to user request", "42P01"),
                                30000,
                                31000)
                        .isEmpty());
        assertTrue(
                QueryInterruptionException.diagnose(
                                new QueryTimeoutException(
                                        "wrapper", new SQLException("connection failure", "08001")),
                                30000,
                                31000)
                        .isEmpty());
 }
 @Test void knownBudgetMetadataSurvivesWrappersAndCyclesAreBounded() {
        var original =
                QueryInterruptionException.diagnose(new SQLException("x", "57014"), 2000, 2100)
                        .orElseThrow();
        assertEquals(
                original,
                QueryInterruptionException.diagnose(
                                new RuntimeException(
                                        new QueryInterruptionException(
                                                original, new SQLException("x", "57014"))),
                                0,
                                0)
                        .orElseThrow());
        var a = new RuntimeException();
        var b = new RuntimeException();
        a.initCause(b);
        b.initCause(a);
        assertTrue(QueryInterruptionException.diagnose(a, 30000, 30020).isEmpty());
 }
}
