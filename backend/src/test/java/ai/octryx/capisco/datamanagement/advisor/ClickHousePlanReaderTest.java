package ai.octryx.capisco.datamanagement.advisor;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** What ClickHouse's EXPLAIN PLAN indexes = 1 says about how much of a table is read. */
class ClickHousePlanReaderTest {

    private static List<String> plan(String text) {
        return List.of(text.split("\n"));
    }

    private static String read(String table, String keys, String condition, String granules) {
        return "    ReadFromMergeTree (" + table + ")\n"
                + "    Indexes:\n"
                + "      PrimaryKey\n"
                + "        Keys:\n"
                + keys
                + "        Condition: " + condition + "\n"
                + "        Parts: 4/4\n"
                + "        Granules: " + granules + "\n";
    }

    @Test
    @DisplayName("The sorting key narrows the read: nothing to say")
    void narrowed() {
        List<String> lines = plan("Expression ((Projection + Before ORDER BY))\n"
                + "  Filter (WHERE)\n"
                + read("db.event", "          tenant_id\n", "(tenant_id in [5, 5])", "1/1100"));
        List<ClickHousePlanReader.TableRead> reads = ClickHousePlanReader.reads(lines);
        assertEquals(1, reads.size());
        assertEquals("db.event", reads.get(0).table());
        assertEquals(List.of("tenant_id"), reads.get(0).keys());
        assertEquals("(tenant_id in [5, 5])", reads.get(0).condition());
        assertEquals(1, reads.get(0).selected());
        assertEquals(1100, reads.get(0).total());
        List<Advice> advice = ClickHousePlanReader.advise(lines, null);
        assertTrue(advice.isEmpty(), advice.toString());
        assertTrue(ClickHousePlanReader.message(lines, advice).contains("nothing stands out"));
    }

    @Test
    @DisplayName("All granules read: the whole table, certain, with the sorting key named")
    void wholeTable() {
        List<String> lines = plan("Expression ((Projection + Before ORDER BY))\n"
                + "  Filter (WHERE)\n"
                + read("db.event", "          tenant_id\n          toDate(created_at)\n", "true", "1100/1100")
                + "        Search Algorithm: generic exclusion search\n");
        List<Advice> advice = ClickHousePlanReader.advise(lines, "Dataset 8 (event)");
        assertEquals(1, advice.size());
        Advice a = advice.get(0);
        assertEquals("Reads the whole table", a.title());
        assertEquals(Advice.CERTAIN, a.confidence());
        assertEquals(Advice.QUERY, a.kind());
        assertEquals("Dataset 8 (event)", a.where());
        assertTrue(a.action().contains("tenant_id, toDate(created_at)"), a.action());
        assertEquals(1100L, a.evidence().get("granulesTotal"));
    }

    @Test
    @DisplayName("Most granules read: worth a look")
    void partial() {
        List<String> lines = plan(read("db.event", "          tenant_id\n", "(tenant_id in [1, 900])", "800/1000"));
        List<Advice> advice = ClickHousePlanReader.advise(lines, null);
        assertEquals(1, advice.size());
        assertEquals("Reads most of the table", advice.get(0).title());
        assertEquals(Advice.WORTH_A_LOOK, advice.get(0).confidence());
        assertEquals("the statement", advice.get(0).where());
    }

    @Test
    @DisplayName("A skip index after the primary key counts: what is read is the last step's selection")
    void skipIndexNarrows() {
        List<String> lines = plan(read("db.event", "          tenant_id\n", "true", "1000/1000")
                + "      Skip\n"
                + "        Name: idx_status\n"
                + "        Description: set GRANULARITY 1\n"
                + "        Parts: 1/4\n"
                + "        Granules: 10/1000\n");
        List<ClickHousePlanReader.TableRead> reads = ClickHousePlanReader.reads(lines);
        assertEquals(10, reads.get(0).selected());
        assertEquals(1000, reads.get(0).total());
        assertEquals(List.of("tenant_id"), reads.get(0).keys());
        assertTrue(ClickHousePlanReader.advise(lines, null).isEmpty());
    }

    @Test
    @DisplayName("No primary-key step: a soft note that nothing narrows the read")
    void noPrimaryKey() {
        List<String> lines = plan("Expression ((Projection + Before ORDER BY))\n"
                + "  ReadFromMergeTree (db.raw_log)\n");
        List<Advice> advice = ClickHousePlanReader.advise(lines, null);
        assertEquals(1, advice.size());
        assertEquals("No sorting key narrows this read", advice.get(0).title());
        assertEquals(Advice.WORTH_A_LOOK, advice.get(0).confidence());
    }

    @Test
    @DisplayName("A small table read whole is not worth a word")
    void smallTableIgnored() {
        List<String> whole = plan(read("db.country", "          code\n", "true", "3/3"));
        assertTrue(ClickHousePlanReader.advise(whole, null).isEmpty());

        List<String> noKey = plan("  ReadFromMergeTree (db.tiny)\n"
                + "  Indexes:\n"
                + "    MinMax\n"
                + "      Condition: true\n"
                + "      Parts: 1/1\n"
                + "      Granules: 2/2\n");
        assertTrue(ClickHousePlanReader.advise(noKey, null).isEmpty());
    }

    @Test
    @DisplayName("A join reads two tables; each is judged on its own")
    void multipleReads() {
        List<String> lines = plan("Expression ((Projection + Before ORDER BY))\n"
                + "  Join (JOIN FillRightFirst)\n"
                + "    Expression (Before JOIN)\n"
                + read("db.event", "          tenant_id\n", "(tenant_id in [5, 5])", "2/1100")
                + "    Expression ((Joined actions + (Rename joined columns + (Projection + Before ORDER BY))))\n"
                + read("db.customer", "          customer_id\n", "true", "500/500"));
        List<ClickHousePlanReader.TableRead> reads = ClickHousePlanReader.reads(lines);
        assertEquals(2, reads.size());
        assertEquals("db.customer", reads.get(1).table());
        assertEquals(List.of("customer_id"), reads.get(1).keys());
        List<Advice> advice = ClickHousePlanReader.advise(lines, null);
        assertEquals(1, advice.size());
        assertEquals("ReadFromMergeTree (db.customer)", advice.get(0).node());
    }

    @Test
    @DisplayName("No MergeTree read at all: says so instead of praising the sorting key")
    void noMergeTree() {
        List<String> lines = plan("Expression ((Projection + Before ORDER BY))\n"
                + "  ReadFromStorage (SystemNumbers)\n");
        assertTrue(ClickHousePlanReader.advise(lines, null).isEmpty());
        assertTrue(ClickHousePlanReader.message(lines, List.of()).contains("no MergeTree"));
    }
}
