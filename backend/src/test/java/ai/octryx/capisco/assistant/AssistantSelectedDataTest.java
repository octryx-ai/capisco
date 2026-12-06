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

/** Real DatasetQueryService + JDBC + tenant filtering, not a mocked SELECT response. */
class AssistantSelectedDataTest extends AssistantSelectedDataFixture {
    @Test
    void virtualSelectOneDatasetUsesApprovedRelationAndKeepsTenantGuard() {
        String url = "jdbc:h2:mem:assistant-selection;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE";
        var jdbc = new JdbcTemplate(new DriverManagerDataSource(url, "sa", "fixture"));
        jdbc.execute(
                "CREATE TABLE orders(id INT PRIMARY KEY,tenant INT,amount INT,private_detail"
                    + " VARCHAR)");
        jdbc.update("INSERT INTO orders VALUES(1,7,100,'never-send'),(2,8,200,'foreign-detail')");
        var source = new DataSource();
        source.setId(1L);
        source.setName("fixture");
        source.setDriverClass("org.h2.Driver");
        source.setUseCustomUrl(true);
        source.setConnectionUrl(url);
        source.setUsername("sa");
        source.setPassword("fixture");
        source.setTenantColumn("tenant");
        source.setTenantKeyKind("DATA_ID");
        var dataset = new Dataset();
        dataset.setId(9L);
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
        var auth = new TestingAuthenticationToken("tenant-user", null, "ROLE_USER");
        SecurityContextHolder.getContext().setAuthentication(auth);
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
                        authentication();
                        return "scope";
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
                        return List.of();
                    }
                };
        var pools = new PooledDataSourceProvider(new EnvironmentVariableService(null));
        ReflectionTestUtils.setField(pools, "maximum", 1);
        ReflectionTestUtils.setField(pools, "minimumIdle", 0);
        ReflectionTestUtils.setField(pools, "waitTimeMs", 15000L);
        var monitored = new JdbcMetadataFixture(url, "sa", "fixture").monitored;
        QueryLogRepository logs = repository(QueryLogRepository.class, (m, a) -> a[0]);
        var queryService =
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
                        10,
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
                        identity.authentication();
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
                        "{\"demo_orders\":{\"keyColumns\":[\"id\"],\"fields\":[\"id\",\"amount\"],\"sourceTable\":\"orders\",\"dataAsOf\":\"Watermark"
                            + " unknown\"}}");
        var tools =
                new AssistantTools(
                        identity,
                        settings,
                        pages,
                        new AssistantDataPolicy(settings),
                        datasets,
                        queryService,
                        null,
                        null,
                        List.of());
        tools.setDataAuthorization(
                new AssistantDataAuthorization(datasets, userContext, tenantContext));
        try {
            var ctx =
                    new AssistantTools.Context(
                            10L,
                            false,
                            Map.of(),
                            List.of(new AssistantTools.Selection("demo_orders", Map.of("id", 1))));
            var execution =
                    new AssistantTools.Execution(
                            ctx, "scope", new ArrayList<>(), new ArrayList<>(), new ArrayList<>());
            String result =
                    AssistantJson.write(
                            tools.execute(
                                    "read_selection",
                                    AssistantJson.read("{\"index\":0}"),
                                    execution));
            for (String alias : List.of("reasoning", "local")) {
                var userModel =
                        new AssistantTools.Execution(
                                ctx,
                                "scope",
                                new ArrayList<>(),
                                new ArrayList<>(),
                                new ArrayList<>(),
                                alias);
                assertTrue(
                        AssistantJson.write(
                                        tools.execute(
                                                "read_selection",
                                                AssistantJson.read("{\"index\":0}"),
                                                userModel))
                                .contains("100"));
            }
            assertThrows(
                    AccessDeniedException.class,
                    () ->
                            tools.execute(
                                    "read_selection",
                                    AssistantJson.read("{\"index\":0}"),
                                    new AssistantTools.Execution(
                                            ctx,
                                            "scope",
                                            new ArrayList<>(),
                                            new ArrayList<>(),
                                            new ArrayList<>(),
                                            "fast")));
            assertTrue(result.contains("100"), result);
            assertFalse(result.contains("private_detail"));
            assertFalse(result.contains("never-send"));
            assertFalse(result.contains("SELECT"));
            var changedDuringRead = new java.util.concurrent.atomic.AtomicInteger();
            var unstableTools =
                    new AssistantTools(
                            identity,
                            settings,
                            pages,
                            new AssistantDataPolicy(settings),
                            datasets,
                            queryService,
                            null,
                            null,
                            List.of());
            unstableTools.setDataAuthorization(
                    new AssistantDataAuthorization(datasets, userContext, tenantContext) {
                        @Override
                        public String stamp(String name) {
                            return changedDuringRead.incrementAndGet() == 1 ? "before" : "after";
                        }
                    });
            var unstableExecution =
                    new AssistantTools.Execution(
                            ctx, "scope", new ArrayList<>(), new ArrayList<>(), new ArrayList<>());
            assertThrows(
                    AccessDeniedException.class,
                    () ->
                            unstableTools.execute(
                                    "read_selection",
                                    AssistantJson.read("{\"index\":0}"),
                                    unstableExecution));
            assertTrue(unstableExecution.sources().isEmpty());
            var foreign =
                    new AssistantTools.Context(
                            10L,
                            false,
                            Map.of(),
                            List.of(new AssistantTools.Selection("demo_orders", Map.of("id", 2))));
            String denied =
                    AssistantJson.write(
                            tools.execute(
                                    "read_selection",
                                    AssistantJson.read("{\"index\":0}"),
                                    new AssistantTools.Execution(
                                            foreign,
                                            "scope",
                                            new ArrayList<>(),
                                            new ArrayList<>(),
                                            new ArrayList<>())));
            assertFalse(denied.contains("200"), denied);
            assertTrue(denied.contains("\"rows\":[]"), denied);
            jdbc.update("UPDATE orders SET private_detail=? WHERE id=1", "X".repeat(401));
            var textSettings =
                    AssistantSafetyTest.settings(
                            "http://localhost/v1/chat/completions",
                            "",
                            true,
                            "{\"demo_orders\":{\"keyColumns\":[\"id\"],\"fields\":[\"id\",\"private_detail\"],\"sourceTable\":\"orders\"}}");
            var textTools =
                    new AssistantTools(
                            identity,
                            textSettings,
                            pages,
                            new AssistantDataPolicy(textSettings),
                            datasets,
                            queryService,
                            null,
                            null,
                            List.of());
            textTools.setDataAuthorization(
                    new AssistantDataAuthorization(datasets, userContext, tenantContext));
            var limited =
                    AssistantJson.read(
                            AssistantJson.write(
                                    textTools.execute(
                                            "read_selection",
                                            AssistantJson.read("{\"index\":0}"),
                                            execution)));
            assertFalse(limited.path("source").path("truncated").asBoolean());
            assertEquals(401, limited.path("rows").get(0).path("private_detail").asText().length());
            SecurityContextHolder.clearContext();
            assertThrows(
                    AccessDeniedException.class,
                    () ->
                            tools.execute(
                                    "read_selection",
                                    AssistantJson.read("{\"index\":0}"),
                                    execution));
        } finally {
            pools.purge();
            SecurityContextHolder.clearContext();
            jdbc.execute("DROP TABLE orders");
        }
    }
}
