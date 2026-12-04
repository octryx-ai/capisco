package ai.octryx.capisco.datamanagement.modelling;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A plan has to say which datasets it breaks. */
class ChangeImpactTest {

    private static ChangeStep step(String action, String objectKey) {
        return new ChangeStep.Builder(action, objectKey, action + " " + objectKey).at(1);
    }

    @Test
    @DisplayName("A step is read down to the table and column it concerns")
    void stepsAreReadCorrectly() throws Exception {
        var tableOf = ChangeImpact.class.getDeclaredMethod("tableOf", ChangeStep.class);
        var columnOf = ChangeImpact.class.getDeclaredMethod("columnOf", ChangeStep.class);
        tableOf.setAccessible(true);
        columnOf.setAccessible(true);

        ChangeStep column = step(ChangeStep.DROP_COLUMN, "COLUMN:customer.priority_score");
        assertEquals("customer", tableOf.invoke(null, column));
        assertEquals("priority_score", columnOf.invoke(null, column));

        ChangeStep table = step(ChangeStep.DROP_TABLE, "TABLE:customer");
        assertEquals("customer", tableOf.invoke(null, table));
        assertEquals(null, columnOf.invoke(null, table));

        // A detached partition is reported against its parent, the table a dataset reads.
        ChangeStep partition = step(ChangeStep.DETACH_PARTITION, "PARTITION:orders/orders_2026_05");
        assertEquals("orders", tableOf.invoke(null, partition));
    }

    @Test
    @DisplayName("Only steps that take something away are considered")
    void additionsAreNotReported() throws Exception {
        var takes = ChangeImpact.class.getDeclaredMethod("takesSomethingAway", ChangeStep.class);
        takes.setAccessible(true);

        /* Adding a column breaks no reader and is not reported. */
        assertEquals(false, takes.invoke(null, step(ChangeStep.ADD_COLUMN, "COLUMN:customer.x")));
        assertEquals(false, takes.invoke(null, step(ChangeStep.CREATE_INDEX, "INDEX:ix")));
        assertEquals(true, takes.invoke(null, step(ChangeStep.DROP_COLUMN, "COLUMN:customer.x")));
        assertEquals(true, takes.invoke(null, step(ChangeStep.ALTER_COLUMN, "COLUMN:customer.x")));
        assertEquals(true, takes.invoke(null, step(ChangeStep.DROP_TABLE, "TABLE:customer")));
    }

    @Test
    @DisplayName("Nothing found is said as a sentence, not as an empty list")
    void nothingFoundIsStated() {
        assertTrue(ChangeImpact.reading(List.of()).contains("Nothing built on this data source"),
                ChangeImpact.reading(List.of()));
    }

    @Test
    @DisplayName("Breaking and mentioning are counted apart")
    void certaintyIsKeptApart() {
        String reading = ChangeImpact.reading(List.of(
                new ChangeImpact.Impact(ChangeImpact.DATASET, "customer_summary", "data source",
                        "customer.priority_score", "s", ChangeImpact.BREAKS, "r"),
                new ChangeImpact.Impact(ChangeImpact.PAGE, "Sales Overview",
                        "customer_summary", "customer.country", "s", ChangeImpact.MENTIONS, "r")));

        /* A mention and a break must stay distinct. */
        assertTrue(reading.contains("stop working"), reading);
        // The page is named, not just counted.
        assertTrue(reading.contains("Sales Overview"), reading);
    }

    @Test
    @DisplayName("A name matches as a whole word, so country is not country_code")
    void wholeWordsOnly() throws Exception {
        var mentions = ChangeImpact.class.getDeclaredMethod("mentions", String.class, String.class);
        mentions.setAccessible(true);

        /* Whole-word matching keeps warnings specific. */
        assertEquals(true, mentions.invoke(null, "SELECT country FROM customer", "country"));
        assertEquals(true, mentions.invoke(null, "SELECT c.country, x FROM t c", "country"));
        assertEquals(false, mentions.invoke(null, "SELECT country_code FROM customer", "country"));
        assertEquals(false, mentions.invoke(null, "SELECT mycountry FROM customer", "country"));
    }

    @Test
    @DisplayName("One line per thing, however many steps reach it")
    void oneLinePerThing() throws Exception {
        var dedupe = ChangeImpact.class.getDeclaredMethod("dedupe", List.class);
        dedupe.setAccessible(true);

        List<ChangeImpact.Impact> in = List.of(
                new ChangeImpact.Impact(ChangeImpact.PAGE, "Analysis", "ds", "customer.a",
                        "step one", ChangeImpact.MENTIONS, "r"),
                new ChangeImpact.Impact(ChangeImpact.PAGE, "Analysis", "ds", "customer.a",
                        "step two", ChangeImpact.BREAKS, "r"));

        @SuppressWarnings("unchecked")
        List<ChangeImpact.Impact> out = (List<ChangeImpact.Impact>) dedupe.invoke(null, in);

        // One line per page, carrying the stronger of the two verdicts.
        assertEquals(1, out.size());
        assertEquals(ChangeImpact.BREAKS, out.get(0).finding());
    }
}
