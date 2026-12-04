package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.PooledDataSourceProvider;
import ai.octryx.capisco.querymonitor.service.JdbcMetadataFixture;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import ai.octryx.capisco.tenant.TenantFilterService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.security.access.AccessDeniedException;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.*;

/** Exact opt-in local disposable PostgreSQL; no customer rows, tables or writes. */
@EnabledIfEnvironmentVariable(
        named = "CAPISCO_QUERY_METADATA_TEST_URL",
        matches = "jdbc:postgresql://127\\.0\\.0\\.1:15468/capisco_query_metadata_test")
class DatasetQueryMetadataPostgresTest {
    static final String SELECT =
            """
SELECT /* grid_columns_fixture */ 1 AS row_id, 'SYNTHETIC-COLUMNS-1'::text AS ticket_ref,
100 AS priority, 'New'::text AS status, 42.25::numeric AS amount, 'EUR'::text AS currency,
'configured hidden'::text AS configured_hidden, 'viewer preference'::text AS preference_target,
'grid_columns_fixture'::text AS unconfigured_result FROM (VALUES (1)) AS owned_fixture(seed)""";
    static final List<String> COLUMNS =
            List.of(
                    "row_id",
                    "ticket_ref",
                    "priority",
                    "status",
                    "amount",
                    "currency",
                    "configured_hidden",
                    "preference_target",
                    "unconfigured_result");
    JdbcMetadataFixture fixture;
    DatasetQueryService service;
    final AtomicBoolean allowed = new AtomicBoolean(true);
    final AtomicBoolean admin = new AtomicBoolean(true);

    @BeforeEach void prepare() throws Exception {
        String url = System.getenv("CAPISCO_QUERY_METADATA_TEST_URL");
        assertEquals("jdbc:postgresql://127.0.0.1:15468/capisco_query_metadata_test", url);
        fixture =
                new JdbcMetadataFixture(
                        url,
                        System.getenv("CAPISCO_QUERY_METADATA_TEST_USER"),
                        System.getenv("CAPISCO_QUERY_METADATA_TEST_PASSWORD"));
        try (var connection = fixture.raw.getConnection()) {
            assertEquals(
                    "PostgreSQL",
                    connection.getMetaData().getDatabaseProductName(),
                    "No H2 fallback counts as PostgreSQL evidence");
        }
        var dataSource = new DataSource();dataSource.setId(65L);
        dataSource.setName("owned-metadata-pg");
        dataSource.setUseCustomUrl(true);dataSource.setConnectionUrl(url);
        dataSource.setDriverClass("org.postgresql.Driver");
        dataSource.setUsername("metadata_fixture");dataSource.setPassword("fixture-only-metadata");
        var dataset = new Dataset();dataset.setId(65L);
        dataset.setName("owned-metadata-values");
        dataset.setDataSource(dataSource);
        var repository = JdbcMetadataFixture.proxy(DatasetRepository.class, (method, args) -> {
            if (method.equals("findById") && args[0].equals(65L)) return Optional.of(dataset);
            throw new UnsupportedOperationException(method);
        });
        var user =
                new UserContextService(null) {
                    @Override
                    public boolean hasDatasetAccess() {
                        return allowed.get();
                    }

                    @Override
                    public boolean isCurrentUserAdmin() {
                        return admin.get();
                    }

                    @Override
                    public String getCurrentUserAccessSummary() {
                        return "owned metadata test actor";
                    }

                    @Override
                    public List<String> getCurrentUserRlsClauses() {
                        return admin.get() ? List.of() : List.of("tenantid = 900065");
                    }
                };
        var tenants = new TenantFilterService(null, new SQLQueryModifier(), null) {
            @Override public String apply(String query, DataSource source, Mode mode) {return query;}
        };
        var pools = new PooledDataSourceProvider(null) {
            @Override public javax.sql.DataSource forValue(DataSource source, String url, String user, String password) {return fixture.source;}
        };
        service = new DatasetQueryService(repository, null, fixture.logRepository, user, new SQLQueryModifier(), tenants,
                null, fixture.monitored, pools, fixture.trace);
    }
    @AfterEach void cleanup() {QueryMonitorService.clearOrigin();}

    QueryRequestDTO request(String sql) {var request = new QueryRequestDTO();request.setQuery(sql);request.setLimit(10);return request;}

    @Test void nativeNineAliasEmptyResultRetainsTheExactDataSchemaWithoutASecondStatement() {
        var result = service.executeQuery(65L, request(SELECT + " WHERE false"));
        assertEquals(COLUMNS, result.getColumns());
        assertTrue(result.getRows().isEmpty());
        assertEquals(0, result.getTotalRows());
        assertFalse(result.isHasMore());
        assertEquals(1, fixture.executions.get());assertEquals(1, fixture.preparedSql.size());assertEquals(1, fixture.metadataReads.get());
        assertEquals(1, fixture.statementsNoted.get());assertTrue(fixture.monitor.running().isEmpty());
        assertTrue(fixture.logs.stream().allMatch(log -> "SUCCESS".equals(log.getStatus())));
    }

    @Test void theSameNativeStatementWithDataKeepsExistingValuesAndAllNineAliases() {
        var result = service.executeQuery(65L, request(SELECT));
        assertEquals(COLUMNS, result.getColumns());assertEquals(1, result.getRows().size());
        assertEquals(COLUMNS, List.copyOf(result.getRows().getFirst().keySet()));
        assertEquals("SYNTHETIC-COLUMNS-1", result.getRows().getFirst().get("ticket_ref"));
        assertEquals(1, fixture.executions.get());
    }

    @Test void quotedCaseSensitiveDuplicateAliasesMatchLegacyMapSemanticsIncludingNullFirstValues() {
        String sql =
                "SELECT 1 AS \"Foo\", 2 AS \"FOO\", NULL::integer AS \"NullFirst\", 3 AS"
                    + " \"NULLFIRST\", NULL::text AS \"Nullable\"";
        var legacy = fixture.monitored.query(fixture.template(), 65L, "owned", sql);
        var populated = service.executeQuery(65L, request(sql));
        var empty = service.executeQuery(65L, request(sql + " WHERE false"));
        assertEquals(List.of("Foo", "NullFirst", "Nullable"), empty.getColumns());
        assertEquals(populated.getColumns(), empty.getColumns());assertEquals(legacy, populated.getRows());
        assertEquals(1, populated.getRows().getFirst().get("FOO"));
        assertEquals(3, populated.getRows().getFirst().get("nullfirst"));
        assertEquals(3, fixture.executions.get());
    }

    @Test void countResultHasItsOwnSchemaAndCannotReplaceTheNextEmptyDataResult() {
        var count =
                service.executeQuery(
                        65L,
                        request(
                                "SELECT count(*) AS \"__total\" FROM (VALUES (1)) AS"
                                    + " owned_fixture(seed)"));
        assertEquals(List.of("__total"), count.getColumns());
        assertEquals(1L, count.getRows().getFirst().get("__total"));
        var data = service.executeQuery(65L, request(SELECT + " WHERE false"));
        assertEquals(COLUMNS, data.getColumns());assertTrue(data.getRows().isEmpty());assertEquals(2, fixture.executions.get());
    }

    @Test void aclAndRlsStillPrecedeExecutionAndParametersAndTheExistingLimitRemainEffective() {
        allowed.set(false);assertThrows(AccessDeniedException.class, () -> service.executeQuery(65L, request(SELECT)));
        assertEquals(0, fixture.executions.get());assertEquals(0, fixture.preparedSql.size());
        allowed.set(true);admin.set(false);
        var deniedRows =
                service.executeQuery(
                        65L,
                        request(
                                "SELECT tenantid, value FROM (VALUES (900066, 1)) AS"
                                    + " owned_fixture(tenantid, value)"));
        assertTrue(deniedRows.getRows().isEmpty());
        assertEquals(List.of("tenantid", "value"), deniedRows.getColumns());
        assertTrue(fixture.preparedSql.getFirst().contains("tenantid = 900065"));
        admin.set(true);
        var bounded =
                request(
                        "SELECT owned_fixture.seed AS \"ExactAlias\" FROM generate_series(1, 8) AS"
                            + " owned_fixture(seed) WHERE owned_fixture.seed > ?");
        bounded.setParams(List.of(1));bounded.setLimit(2);
        var result = service.executeQuery(65L, bounded);
        assertEquals(List.of("ExactAlias"), result.getColumns());
        assertEquals(2, result.getRows().size());assertTrue(result.isHasMore());
        assertEquals(2, fixture.executions.get());assertEquals(2, fixture.preparedSql.size());
    }

    @Test void metadataPathKeepsTheExistingRealPostgresTimeoutDiagnosisAndMonitorCleanup() {
        var timed = request("SELECT pg_sleep(3) AS owned_metadata_timeout");
        timed.setTimeoutMs(1000);
        assertTimeoutPreemptively(Duration.ofSeconds(6), () -> assertThrows(QueryInterruptionException.class, () -> service.executeQuery(65L, timed)));
        assertTrue(fixture.monitor.running().isEmpty());assertEquals(1, fixture.executions.get());
        assertTrue(fixture.logs.stream().anyMatch(log -> "ERROR".equals(log.getStatus())));
    }

    @Test void metadataPathStillExposesTheSameStatementToRealPostgresCancellation() throws Exception {
        String query = "SELECT pg_sleep(8) AS owned_metadata_cancel";
        var pool = Executors.newSingleThreadExecutor();
        try {
            var pending = pool.submit(() -> service.executeQuery(65L, request(query)));
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(4);
            boolean active = false;
            var probe = new org.springframework.jdbc.core.JdbcTemplate(fixture.raw);
            while (System.nanoTime() < deadline) {
                if (probe.queryForObject(
                                "SELECT count(*) FROM pg_stat_activity WHERE state='active' AND"
                                    + " query=? AND pid <> pg_backend_pid()",
                                Integer.class,
                                query + "\nLIMIT 10")
                        > 0) {
                    active = true;
                    break;
                }
                Thread.sleep(25);
            }
            assertTrue(active, "Only the actually running synthetic statement may be cancelled");
            var running = fixture.monitor.running();assertEquals(1, running.size());
            assertTrue(fixture.monitor.cancel(running.iterator().next().id));
            var failure = assertThrows(java.util.concurrent.ExecutionException.class, () -> pending.get(3, TimeUnit.SECONDS));
            assertInstanceOf(QueryInterruptionException.class, failure.getCause());
            assertTrue(fixture.monitor.running().isEmpty());assertEquals(1, fixture.executions.get());
            assertTrue(fixture.logs.stream().anyMatch(log -> "CANCELLED".equals(log.getStatus())));
        } finally {pool.shutdownNow();assertTrue(pool.awaitTermination(2, TimeUnit.SECONDS));}
    }
}
