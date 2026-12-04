package ai.octryx.capisco.staging.service;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class SqlChangesTest {

    @Test
    void findsSqlInsideALayoutString() {
        String before =
                "{\"layout\":\"{\\\"components\\\":[{\\\"id\\\":\\\"t1\\\",\\\"query\\\":\\\"SELECT"
                    + " a\\\\n"
                    + "FROM x\\\\n"
                    + "LEFT JOIN y ON 1=1\\\\n"
                    + "ORDER BY a\\\"}]}\"}";
        String after =
                "{\"layout\":\"{\\\"components\\\":[{\\\"id\\\":\\\"t1\\\",\\\"query\\\":\\\"SELECT"
                    + " a\\\\n"
                    + "FROM x\\\\n"
                    + "ORDER BY a\\\"}]}\"}";
        var changes =
                SqlChanges.between(
                        Map.of("pages/layout/p.json", before),
                        Map.of("pages/layout/p.json", after));
        assertEquals(1, changes.size());
        assertEquals("/layout#/components[t1]/query", changes.get(0).location());
        assertEquals(
                "  SELECT a\n  FROM x\n- LEFT JOIN y ON 1=1\n  ORDER BY a\n",
                changes.get(0).diff());
    }

    @Test
    void unchangedFilesAndNonSqlAreQuiet() {
        assertTrue(SqlChanges.between(Map.of("a/b.json", "{\"q\":\"SELECT 1 FROM t\"}"),
                Map.of("a/b.json", "{\"q\":\"SELECT 1 FROM t\"}")).isEmpty());
        assertTrue(SqlChanges.between(Map.of("a/b.json", "{\"t\":\"hello\"}"),
                Map.of("a/b.json", "{\"t\":\"world\"}")).isEmpty());
    }
}
