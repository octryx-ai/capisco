package ai.octryx.capisco.datamanagement.advisor;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Each engine gets its own EXPLAIN - the Postgres form is a syntax error on ClickHouse. */
class PlanEngineTest {

    private static DataSource source(String driver) {
        DataSource ds = new DataSource();
        ds.setName("src");
        ds.setDriverClass(driver);
        return ds;
    }

    @Test
    @DisplayName("The engine is read from the driver class; no driver is an older Postgres source")
    void detection() {
        assertEquals(PlanEngine.POSTGRES, PlanEngine.of(source("org.postgresql.Driver")));
        assertEquals(PlanEngine.POSTGRES, PlanEngine.of(source(null)));
        assertEquals(PlanEngine.POSTGRES, PlanEngine.of(source("")));
        assertEquals(PlanEngine.CLICKHOUSE, PlanEngine.of(source("com.clickhouse.jdbc.ClickHouseDriver")));
        assertEquals(PlanEngine.CLICKHOUSE, PlanEngine.of(source("ru.yandex.clickhouse.ClickHouseDriver")));
        assertEquals(PlanEngine.TRINO, PlanEngine.of(source("io.trino.jdbc.TrinoDriver")));
        assertEquals(PlanEngine.OTHER, PlanEngine.of(source("com.mysql.cj.jdbc.Driver")));
        assertEquals(PlanEngine.OTHER, PlanEngine.of(source("scylla")));
        assertEquals(PlanEngine.POSTGRES, PlanEngine.of(null));
    }

    @Test
    @DisplayName("Labels and what each engine can do")
    void capabilities() {
        assertEquals("PostgreSQL", PlanEngine.POSTGRES.label());
        assertEquals("ClickHouse", PlanEngine.CLICKHOUSE.label());
        assertEquals("Trino", PlanEngine.TRINO.label());
        assertNull(PlanEngine.OTHER.label());
        assertTrue(PlanEngine.POSTGRES.measurable());
        assertTrue(PlanEngine.TRINO.measurable());
        assertFalse(PlanEngine.CLICKHOUSE.measurable());
        assertFalse(PlanEngine.OTHER.measurable());
        assertFalse(PlanEngine.OTHER.plannable());
        assertTrue(PlanEngine.CLICKHOUSE.plannable());
    }

    @Test
    @DisplayName("Postgres: option list, measured with ANALYZE and BUFFERS")
    void postgres() {
        assertEquals("EXPLAIN SELECT 1", PlanEngine.POSTGRES.planStatement("  SELECT 1  ", false, "pg"));
        assertEquals("EXPLAIN (ANALYZE, BUFFERS, VERBOSE) SELECT 1",
                PlanEngine.POSTGRES.planStatement("SELECT 1;", true, "pg"));
    }

    @Test
    @DisplayName("ClickHouse: EXPLAIN PLAN indexes = 1, and a measured plan is refused with a reason")
    void clickhouse() {
        assertEquals("EXPLAIN PLAN indexes = 1 SELECT * FROM t WHERE tenant_id = 5",
                PlanEngine.CLICKHOUSE.planStatement("SELECT * FROM t WHERE tenant_id = 5 ;", false, "ch"));
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> PlanEngine.CLICKHOUSE.planStatement("SELECT 1", true, "Analytics ClickHouse"));
        assertTrue(e.getMessage().contains("Analytics ClickHouse"), e.getMessage());
        assertTrue(e.getMessage().contains("no measured plan"), e.getMessage());
    }

    @Test
    @DisplayName("Trino: EXPLAIN and EXPLAIN ANALYZE")
    void trino() {
        assertEquals("EXPLAIN SELECT 1", PlanEngine.TRINO.planStatement("SELECT 1", false, "t"));
        assertEquals("EXPLAIN ANALYZE SELECT 1", PlanEngine.TRINO.planStatement("SELECT 1", true, "t"));
    }

    @Test
    @DisplayName("Another engine has no plan - said plainly, measured or not")
    void other() {
        for (boolean analyse : new boolean[] {false, true}) {
            IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                    () -> PlanEngine.OTHER.planStatement("SELECT 1", analyse, "redis"));
            assertTrue(e.getMessage().contains("\"redis\" is not a SQL database"), e.getMessage());
        }
    }

    @Test
    @DisplayName("An EXPLAIN is not wrapped in a second one, and an empty statement is refused")
    void noDoubleExplain() {
        assertThrows(IllegalArgumentException.class,
                () -> PlanEngine.CLICKHOUSE.planStatement("explain select 1", false, "ch"));
        assertThrows(IllegalArgumentException.class,
                () -> PlanEngine.POSTGRES.planStatement(" ; ", false, "pg"));
    }

    @Test
    @DisplayName("Every statement an engine builds passes the read-only barrier")
    void passesTheBarrier() {
        DatasetQueryService barrier = new DatasetQueryService(
                null, null, null, null, null, null, null, null, null, null);
        String sql = "SELECT a FROM t WHERE b = 1";
        for (PlanEngine engine : new PlanEngine[] {PlanEngine.POSTGRES, PlanEngine.CLICKHOUSE, PlanEngine.TRINO}) {
            assertEquals(DatasetQueryService.StatementKind.EXPLAIN,
                    barrier.validateQuery(engine.planStatement(sql, false, "s")), engine.name());
            if (engine.measurable()) {
                assertEquals(DatasetQueryService.StatementKind.EXPLAIN,
                        barrier.validateQuery(engine.planStatement(sql, true, "s")), engine.name());
            }
        }
    }
}
