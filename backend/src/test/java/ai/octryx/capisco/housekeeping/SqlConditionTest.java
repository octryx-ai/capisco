package ai.octryx.capisco.housekeeping;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Whether an authored condition can reach outside its brackets, without refusing honest conditions. */
class SqlConditionTest {

    @Test
    @DisplayName("THE case: a condition that closes a bracket it did not open")
    void escapingTheWrappingBrackets() {
        // Composed, this reads: WHERE t < ? AND (1=1) OR (1=1) - and AND binds
        // tighter than OR, so the time limit stops applying to anything.
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> SqlCondition.mustBeSelfContained("1=1) OR (1=1"));
        org.junit.jupiter.api.Assertions.assertTrue(
                e.getMessage().contains("did not open"), e.getMessage());
    }

    @Test
    @DisplayName("A condition that leaves a bracket open swallows what follows it")
    void leavingABracketOpen() {
        assertThrows(IllegalArgumentException.class,
                () -> SqlCondition.mustBeSelfContained("status = 'X' AND (amount > 0"));
    }

    @Test
    @DisplayName("Ordinary conditions are not refused")
    void honestConditionsPass() {
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained("status <> 'OPEN'"));
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained(
                "(status = 'CLOSED' OR status = 'SETTLED') AND amount > 0"));
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained(
                "id NOT IN (SELECT event_id FROM model.ticket_link)"));
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained(null));
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained("   "));
    }

    @Test
    @DisplayName("A bracket inside a string is not structure")
    void bracketsInLiteralsDoNotCount() {
        // Refusing this would teach somebody that the check is wrong, and the
        // next thing they do is find a way around it.
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained("note <> ':-)'"));
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained("note = '('"));
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained("note = ')('"));
    }

    @Test
    @DisplayName("A doubled quote continues the string - it does not end it")
    void escapedQuotesDoNotEndTheLiteral() {
        // If '' were read as "string ends, string begins", everything after it
        // would be treated as text, no brackets would be counted, and the check
        // would pass anything while appearing to work.
        assertThrows(IllegalArgumentException.class,
                () -> SqlCondition.mustBeSelfContained("note = 'it''s )' ) OR (1=1"));
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained("note = 'it''s fine'"));
    }

    @Test
    @DisplayName("A bracket inside a comment is not structure either")
    void bracketsInCommentsDoNotCount() {
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained("amount > 0 -- keep ) these"));
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained("amount > 0 /* ) ( */"));
        assertThrows(IllegalArgumentException.class,
                () -> SqlCondition.mustBeSelfContained("amount > 0 /* ( */ ) OR (1=1"));
    }

    @Test
    @DisplayName("A quoted identifier is not structure")
    void bracketsInQuotedIdentifiersDoNotCount() {
        assertDoesNotThrow(() -> SqlCondition.mustBeSelfContained("\"odd)name\" > 0"));
    }
}
