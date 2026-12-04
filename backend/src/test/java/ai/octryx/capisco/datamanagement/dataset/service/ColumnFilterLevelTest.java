package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The column filters of the grid tile come ON TOP of the existing levels - they replace none, and
 * none overrides another.
 */
class ColumnFilterLevelTest {

    private final SQLQueryModifier modifier = new SQLQueryModifier();

    private static final String TENANT = "__sp.TENANT_ID IN ('T1', 'T2')";

    /** Whitespace does not matter in SQL - it does when comparing texts. */
    private static String flat(String sql) {
        return sql.replaceAll("\\s+", " ").trim();
    }

    /** This is what the query looks like that the tile sends to the server. */
    private static String wrappedSql(String columnFilter) {
        return "SELECT * FROM (\n"
                + "SELECT * FROM ( SELECT * FROM ORDERS ) AS base WHERE status = 1\n"
                + ") AS __sp WHERE " + columnFilter
                + " ORDER BY \"amount\" DESC NULLS LAST LIMIT 25 OFFSET 50";
    }

    @Test
    @DisplayName("The tenant condition is added to the column filter with AND")
    void theTenantIsAddedIn() {
        String result = modifier.injectRlsClauses(
                wrappedSql("(\"amount\" = ?)"), List.of(TENANT));

        assertTrue(flat(result).contains("WHERE ( (\"amount\" = ?) ) AND (" + TENANT + ")"),
                "column filter AND tenant: " + result);
        // The system filter of the inner shell stays untouched.
        assertTrue(result.contains("AS base WHERE status = 1"),
                "the system filter must not get lost: " + result);
        // And the condition lands BEFORE the sort order and the paging point,
        // otherwise the query would simply no longer be SQL.
        assertTrue(result.indexOf(TENANT) < result.indexOf("ORDER BY"),
                "before the sorting: " + result);
        assertTrue(result.contains("LIMIT 25 OFFSET 50"),
                "the paging stays at the end: " + result);
    }

    @Test
    @DisplayName("An OR in the column filter is not defeated by the parentheses")
    void orCannotBeUsedToBypassIt() {
        String withOr = "((\"name\" ILIKE ? OR \"name\" ILIKE ?))";
        String result = modifier.injectRlsClauses(wrappedSql(withOr), List.of(TENANT));

        // The bracket around the OR has to be closed BEFORE the AND arrives.
        assertTrue(flat(result).contains("WHERE ( " + withOr + " ) AND (" + TENANT + ")"),
                "the OR has to stay fully parenthesised: " + result);
    }

    @Test
    @DisplayName("Without a column filter a new WHERE arises - before the sorting")
    void withoutAColumnFilterANewWhereIsCreated() {
        String without = "SELECT * FROM (\nSELECT * FROM ORDERS\n) AS __sp"
                + " ORDER BY \"amount\" ASC NULLS FIRST LIMIT 25 OFFSET 0";

        String result = modifier.injectRlsClauses(without, List.of(TENANT));

        assertTrue(result.contains("WHERE (" + TENANT + ")"), result);
        assertTrue(result.indexOf("WHERE") < result.indexOf("ORDER BY"), result);
    }

    /**
     * The row permissions run over the same path. Two conditions both have to
     * arrive - and both with AND, not one instead of the other.
     */
    @Test
    @DisplayName("Row permissions and the tenant condition are both added")
    void bothServerLevelsArriveThrough() {
        String result = modifier.injectRlsClauses(
                wrappedSql("(\"amount\" > ?)"),
                List.of("__sp.tenant = 7", "__sp.visible = TRUE"));

        assertTrue(result.contains("(__sp.tenant = 7) AND (__sp.visible = TRUE)"), result);
        assertTrue(flat(result).contains("WHERE ( (\"amount\" > ?) ) AND ("), result);
    }
}
