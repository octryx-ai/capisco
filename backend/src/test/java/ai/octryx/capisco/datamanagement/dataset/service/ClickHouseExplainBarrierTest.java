package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * ClickHouse spells EXPLAIN as a kind and settings ({@code EXPLAIN PLAN indexes = 1}).
 * Those pass the read-only barrier; nothing but a read may stand behind them.
 */
class ClickHouseExplainBarrierTest {

    private final DatasetQueryService barrier = new DatasetQueryService(
            null, null, null, null, null, null, null, null, null, null);

    @ParameterizedTest
    @ValueSource(strings = {
            "EXPLAIN PLAN indexes = 1 SELECT * FROM db.event WHERE tenant_id = 5",
            "EXPLAIN PLAN indexes=1, actions = 0 SELECT 1",
            "explain plan indexes = 1\nSELECT a FROM t",
            "EXPLAIN ESTIMATE SELECT count() FROM db.event",
            "EXPLAIN PIPELINE SELECT 1",
            "EXPLAIN SYNTAX SELECT 1",
            "EXPLAIN AST SELECT 1",
            "EXPLAIN PLAN json = 1, description = 0 WITH x AS (SELECT 1 AS a) SELECT a FROM x",
            "EXPLAIN indexes = 1 SELECT 1",
    })
    @DisplayName("ClickHouse EXPLAIN of a read is an EXPLAIN")
    void clickhouseExplainAllowed(String sql) {
        assertEquals(DatasetQueryService.StatementKind.EXPLAIN, barrier.validateQuery(sql));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "EXPLAIN ALTER TABLE db.event DELETE WHERE 1",
            "EXPLAIN PLAN ALTER TABLE db.event DELETE WHERE 1",
            "EXPLAIN INSERT INTO t SELECT 1",
            "EXPLAIN PLAN indexes = 1 INSERT INTO t SELECT 1",
            "EXPLAIN PLAN foo = 1 SELECT 1",
            "EXPLAIN PLAN indexes = 2 SELECT 1",
            "EXPLAIN PLAN indexes = 1 SELECT 1; DROP TABLE t",
            "EXPLAIN QUERY TREE SELECT 1",
            "EXPLAIN TABLE OVERRIDE SELECT 1",
            "EXPLAIN PLAN PLAN SELECT 1",
    })
    @DisplayName("EXPLAIN of a write, or with an unknown kind or setting, is refused")
    void refused(String sql) {
        assertThrows(IllegalArgumentException.class, () -> barrier.validateQuery(sql));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "EXPLAIN SELECT 1",
            "EXPLAIN ANALYZE SELECT 1",
            "EXPLAIN ANALYZE VERBOSE SELECT 1",
            "EXPLAIN (ANALYZE, BUFFERS, VERBOSE) SELECT 1",
            "EXPLAIN (VERBOSE, FORMAT JSON) WITH x AS (SELECT 1) SELECT * FROM x",
    })
    @DisplayName("The Postgres and Trino forms are unchanged")
    void postgresUnchanged(String sql) {
        assertEquals(DatasetQueryService.StatementKind.EXPLAIN, barrier.validateQuery(sql));
    }

    @Test
    @DisplayName("A ClickHouse EXPLAIN gets no LIMIT appended - it would plan a different query")
    void noLimitOnClickHouseExplain() {
        String sql = "EXPLAIN PLAN indexes = 1 SELECT * FROM db.event";
        assertEquals(sql, barrier.addLimitToQueryInternal(sql, 100, 0));
    }
}
