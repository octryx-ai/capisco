package ai.octryx.capisco.assistant;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.*;
import ai.octryx.capisco.datamanagement.dataset.service.*;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.PooledDataSourceProvider;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import ai.octryx.capisco.querymonitor.service.*;
import ai.octryx.capisco.datamanagement.datasource.repository.QueryLogRepository;
import ai.octryx.capisco.tenant.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

/** Typed composite record keys: read-only, tenant and row-level bounded, ambiguous rows refused. */
class AssistantCompositeKeyTest extends AssistantSelectedDataFixture {
    @Test
    void typedCompositeKeysRemainReadOnlyTenantAndRlsBoundedAndRejectAmbiguousRows() {
        String url = "jdbc:h2:mem:assistant-typed;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE";
        var jdbc = new JdbcTemplate(new DriverManagerDataSource(url, "sa", "fixture"));
        jdbc.execute("CREATE SCHEMA demo");
        jdbc.execute(
                "CREATE TABLE demo.events(tenant_id INTEGER,order_id VARCHAR,created_at"
                    + " TIMESTAMP,order_score INT,private_detail VARCHAR)");
        jdbc.update(
                "INSERT INTO demo.events VALUES (7,'own',TIMESTAMP '2026-10-07"
                    + " 10:00:00',40,'no-PII'),(8,'foreign',TIMESTAMP '2026-10-07"
                    + " 10:00:00',30,'foreign-PII'),(7,'rls-denied',TIMESTAMP '2026-10-07"
                    + " 10:00:00',95,'no-PII')");
        var source = new DataSource();
        source.setId(1L);
        source.setName("fixture");
        source.setDriverClass("org.h2.Driver");
        source.setUseCustomUrl(true);
        source.setConnectionUrl(url);
        source.setUsername("sa");
        source.setPassword("fixture");
        source.setTenantColumn("tenant_id");
        source.setTenantKeyKind("DATA_ID");
        var dataset = new Dataset();
        dataset.setId(2L);
        dataset.setName("demo_orders");
        dataset.setType(Dataset.DatasetType.VIRTUAL);
        dataset.setQuery("SELECT 1");
        dataset.setDataSource(source);
        DatasetRepository datasets =
                repository(
                        DatasetRepository.class,
                        (m, a) ->
                                switch (m) {
                                    case "findById" -> Optional.of(dataset);
                                    case "findFirstByNameOrderByIdAsc" -> dataset;
                                    default -> throw new UnsupportedOperationException(m);
                                });
        SecurityContextHolder.getContext()
                .setAuthentication(
                        new TestingAuthenticationToken("tenant-user", null, "ROLE_USER"));
        var identity =
                new AssistantIdentity(null) {
                    @Override
                    public org.springframework.security.core.Authentication authentication() {
                        var a = SecurityContextHolder.getContext().getAuthentication();
                        if (a == null)
                            throw new AccessDeniedException("assistant.identityRequired");
                        return a;
                    }

                    @Override
                    public String scope() {
                        return "typed-scope";
                    }
                };
        var tenantContext =
                new TenantContextService(null, null) {
                    @Override
                    public Optional<Set<String>> visibleTenantKeys(TenantKeyKind kind) {
                        return Optional.of(Set.of("7"));
                    }

                    @Override
                    public boolean reachesAllTenants() {
                        return false;
                    }
                };
        var userContext =
                new UserContextService(null) {
                    @Override
                    public Set<String> getCurrentUserRoles() {
                        return Set.of("USER");
                    }

                    @Override
                    public boolean hasDatasetAccess() {
                        return true;
                    }

                    @Override
                    public boolean isCurrentUserAdmin() {
                        return false;
                    }

                    @Override
                    public List<String> getCurrentUserRlsClauses() {
                        return List.of("order_score <= 50");
                    }
                };
        var pools = new PooledDataSourceProvider(new EnvironmentVariableService(null));
        ReflectionTestUtils.setField(pools, "maximum", 1);
        ReflectionTestUtils.setField(pools, "minimumIdle", 0);
        ReflectionTestUtils.setField(pools, "waitTimeMs", 15000L);
        var monitorFixture = new JdbcMetadataFixture(url, "sa", "fixture");
        var monitored =
                new MonitoredJdbc(monitorFixture.monitor) {
                    @Override
                    public QueryData queryWithMetadata(
                            JdbcTemplate j, Long id, String name, String sql, Object... args) {
                        assertTrue(sql.stripLeading().toUpperCase().startsWith("SELECT"));
                        return super.queryWithMetadata(j, id, name, sql, args);
                    }
                };
        QueryLogRepository logs = repository(QueryLogRepository.class, (m, a) -> a[0]);
        var service =
                new DatasetQueryService(
                        datasets,
                        null,
                        logs,
                        userContext,
                        new SQLQueryModifier(),
                        new TenantFilterService(tenantContext, new SQLQueryModifier()),
                        null,
                        monitored,
                        pools,
                        new TraceService());
        var page =
                new AssistantPageService.Page(
                        18,
                        "Fixture",
                        1000,
                        "hash",
                        AssistantJson.read(
                                "{\"containers\":[{\"components\":[{\"dataset\":\"demo_orders\"}]}]}"),
                        false,
                        1000,
                        -1);
        var pages =
                new AssistantPageService(null, null, null, null, null, null) {
                    @Override
                    public Page snapshot(long id, boolean draft) {
                        return page;
                    }

                    @Override
                    public void requireHistorySource(
                            com.fasterxml.jackson.databind.JsonNode source) {}
                };
        var settings =
                AssistantSafetyTest.settings(
                        "http://localhost/v1/chat/completions",
                        "",
                        true,
                        "{\"demo_orders\":{\"sourceTable\":\"demo.events\",\"keyColumns\":[\"tenant_id\",\"order_id"
                                + "\",\"created_at\"],\"keyTypes\":{\"tenant_id\":\"LONG\",\"order_id\":\"STRING\",\"created_"
                                + "at\":\"TIMESTAMP\"},\"fields\":[\"tenant_id\",\"order_id\",\"created_at\",\"order_score\"]"
                                + ",\"allowedModels\":[\"default\",\"reasoning\",\"local\"]}}");
        var tools =
                new AssistantTools(
                        identity,
                        settings,
                        pages,
                        new AssistantDataPolicy(settings),
                        datasets,
                        service,
                        null,
                        null,
                        List.of());
        tools.setDataAuthorization(
                new AssistantDataAuthorization(datasets, userContext, tenantContext));
        java.util.function.BiFunction<Integer, String, AssistantTools.Context> context =
                (tenant, key) ->
                        new AssistantTools.Context(
                                18L,
                                false,
                                Map.of(),
                                List.of(
                                        new AssistantTools.Selection(
                                                "demo_orders",
                                                Map.of(
                                                        "tenant_id",
                                                        tenant,
                                                        "order_id",
                                                        key,
                                                        "created_at",
                                                        "2026-10-07T10:00:00"))));
        java.util.function.Function<AssistantTools.Context, Object> read =
                c ->
                        tools.execute(
                                "read_selection",
                                AssistantJson.read("{\"index\":0}"),
                                new AssistantTools.Execution(
                                        c,
                                        "typed-scope",
                                        new ArrayList<>(),
                                        new ArrayList<>(),
                                        new ArrayList<>(),
                                        "reasoning"));
        try {
            var own = AssistantJson.read(AssistantJson.write(read.apply(context.apply(7, "own"))));
            assertEquals(40, own.path("rows").get(0).path("order_score").asInt());
            assertFalse(own.toString().contains("private_detail"));
            assertFalse(own.toString().contains("no-PII"));
            assertTrue(
                    AssistantJson.read(AssistantJson.write(read.apply(context.apply(8, "foreign"))))
                            .path("rows")
                            .isEmpty());
            assertTrue(
                    AssistantJson.read(
                                    AssistantJson.write(read.apply(context.apply(7, "rls-denied"))))
                            .path("rows")
                            .isEmpty());
            // Server-owned page-table query supplies computed values and full long text, not client
            // rows.
            String longText = "evidence-" + "X".repeat(800);
            String computedSql =
                    "SELECT tenant_id,order_id,created_at,order_score, private_detail, '"
                            + longText
                            + "' AS hint_html, order_score*2 AS computed_score";
            for (int n = 0; n < 70; n++) computedSql += ", " + n + " AS extra_" + n;
            computedSql += " FROM demo.events ORDER BY created_at DESC";
            final String pageSql = computedSql;
            var fullPage =
                    new AssistantPageService.Page(
                            18,
                            "Fixture",
                            1000,
                            "hash",
                            AssistantJson.read(
                                    AssistantJson.write(
                                            Map.of(
                                                    "containers",
                                                    List.of(
                                                            Map.of(
                                                                    "components",
                                                                    List.of(
                                                                            Map.of(
                                                                                    "id",
                                                                                    "grid",
                                                                                    "type",
                                                                                    "aggrid",
                                                                                    "dataset",
                                                                                    2,
                                                                                    "properties",
                                                                                    Map.of(
                                                                                            "query",
                                                                                            pageSql)))))))),
                            false,
                            1000,
                            -1);
            var livePage = new java.util.concurrent.atomic.AtomicReference<>(fullPage);
            var fullPages =
                    new AssistantPageService(null, null, null, null, null, null) {
                        @Override
                        public Page snapshot(long id, boolean draft) {
                            return livePage.get();
                        }

                        @Override
                        public void requireHistorySource(
                                com.fasterxml.jackson.databind.JsonNode source) {}
                    };
            String fullPolicy =
                    "{\"demo_orders\":{\"sourceMode\":\"PAGE_QUERY\",\"allFields\":true,\"keyColumns\":[\"tenan"
                            + "t_id\",\"order_id\",\"created_at\"],\"keyTypes\":{\"tenant_id\":\"LONG\",\"order_id\":\"ST"
                            + "RING\",\"created_at\":\"TIMESTAMP\"},\"allowedModels\":[\"default\",\"reasoning\",\"local"
                            + "\"]}}";
            var fullSettings =
                    AssistantSafetyTest.settings(
                            "http://localhost/v1/chat/completions", "", true, fullPolicy);
            var fullTools =
                    new AssistantTools(
                            identity,
                            fullSettings,
                            fullPages,
                            new AssistantDataPolicy(fullSettings),
                            datasets,
                            service,
                            null,
                            null,
                            List.of());
            fullTools.setDataAuthorization(
                    new AssistantDataAuthorization(datasets, userContext, tenantContext));
            var reference = context.apply(7, "own").selections().getFirst();
            var selected =
                    new AssistantTools.Context(
                            18L,
                            false,
                            Map.of(),
                            List.of(
                                    new AssistantTools.Selection(
                                            "demo_orders", reference.keys(), "grid")));
            var entire =
                    AssistantJson.read(
                            AssistantJson.write(
                                    fullTools.execute(
                                            "read_selection",
                                            AssistantJson.read("{\"index\":0}"),
                                            new AssistantTools.Execution(
                                                    selected,
                                                    "typed-scope",
                                                    new ArrayList<>(),
                                                    new ArrayList<>(),
                                                    new ArrayList<>(),
                                                    "local"))));
            assertEquals(longText, entire.path("rows").get(0).path("hint_html").asText());
            assertEquals(80, entire.path("rows").get(0).path("computed_score").asInt());
            assertTrue(entire.path("rows").get(0).size() > 70);
            assertEquals("no-PII", entire.path("rows").get(0).path("private_detail").asText());
            assertFalse(entire.path("source").path("truncated").asBoolean());
            assertThrows(
                    IllegalArgumentException.class,
                    () ->
                            fullTools.execute(
                                    "read_selection",
                                    AssistantJson.read("{\"index\":0}"),
                                    new AssistantTools.Execution(
                                            context.apply(7, "own"),
                                            "typed-scope",
                                            new ArrayList<>(),
                                            new ArrayList<>(),
                                            new ArrayList<>(),
                                            "local")));
            var wrong =
                    new AssistantTools.Context(
                            18L,
                            false,
                            Map.of(),
                            List.of(
                                    new AssistantTools.Selection(
                                            "demo_orders", reference.keys(), "other-table")));
            assertThrows(
                    AccessDeniedException.class,
                    () ->
                            fullTools.execute(
                                    "read_selection",
                                    AssistantJson.read("{\"index\":0}"),
                                    new AssistantTools.Execution(
                                            wrong,
                                            "typed-scope",
                                            new ArrayList<>(),
                                            new ArrayList<>(),
                                            new ArrayList<>(),
                                            "local")));
            var pinnedPolicy = AssistantJson.read(fullPolicy);
            ((com.fasterxml.jackson.databind.node.ObjectNode) pinnedPolicy.path("demo_orders"))
                    .put("sourceQuery", pageSql);
            var pinnedSettings =
                    AssistantSafetyTest.settings(
                            "http://localhost/v1/chat/completions",
                            "",
                            true,
                            AssistantJson.write(pinnedPolicy));
            var pinnedTools =
                    new AssistantTools(
                            identity,
                            pinnedSettings,
                            fullPages,
                            new AssistantDataPolicy(pinnedSettings),
                            datasets,
                            service,
                            null,
                            null,
                            List.of());
            pinnedTools.setDataAuthorization(
                    new AssistantDataAuthorization(datasets, userContext, tenantContext));
            assertTrue(
                    AssistantJson.write(
                                    pinnedTools.execute(
                                            "read_selection",
                                            AssistantJson.read("{\"index\":0}"),
                                            new AssistantTools.Execution(
                                                    selected,
                                                    "typed-scope",
                                                    new ArrayList<>(),
                                                    new ArrayList<>(),
                                                    new ArrayList<>(),
                                                    "default")))
                            .contains("computed_score"));
            String oversizedSql = "SELECT *, REPEAT('x',131073) AS huge FROM demo.events";
            livePage.set(
                    new AssistantPageService.Page(
                            18,
                            "Fixture",
                            1000,
                            "hash",
                            AssistantJson.read(
                                    AssistantJson.write(
                                            Map.of(
                                                    "containers",
                                                    List.of(
                                                            Map.of(
                                                                    "components",
                                                                    List.of(
                                                                            Map.of(
                                                                                    "id",
                                                                                    "grid",
                                                                                    "type",
                                                                                    "aggrid",
                                                                                    "dataset",
                                                                                    2,
                                                                                    "properties",
                                                                                    Map.of(
                                                                                            "query",
                                                                                            oversizedSql)))))))),
                            false,
                            1000,
                            -1));
            assertThrows(
                    AccessDeniedException.class,
                    () ->
                            pinnedTools.execute(
                                    "read_selection",
                                    AssistantJson.read("{\"index\":0}"),
                                    new AssistantTools.Execution(
                                            selected,
                                            "typed-scope",
                                            new ArrayList<>(),
                                            new ArrayList<>(),
                                            new ArrayList<>(),
                                            "default")));
            var oversized =
                    assertThrows(
                            IllegalArgumentException.class,
                            () ->
                                    fullTools.execute(
                                            "read_selection",
                                            AssistantJson.read("{\"index\":0}"),
                                            new AssistantTools.Execution(
                                                    selected,
                                                    "typed-scope",
                                                    new ArrayList<>(),
                                                    new ArrayList<>(),
                                                    new ArrayList<>(),
                                                    "local")));
            assertEquals("assistant.recordPayloadLimit", oversized.getMessage());
            livePage.set(fullPage);
            jdbc.update(
                    "INSERT INTO demo.events VALUES (7,'own',TIMESTAMP '2026-10-07"
                        + " 10:00:00',41,'duplicate')");
            assertThrows(IllegalArgumentException.class, () -> read.apply(context.apply(7, "own")));
            assertEquals(4, jdbc.queryForObject("SELECT COUNT(*) FROM demo.events", Integer.class));
        } finally {
            pools.purge();
            SecurityContextHolder.clearContext();
            jdbc.execute("DROP SCHEMA demo CASCADE");
        }
    }
}
