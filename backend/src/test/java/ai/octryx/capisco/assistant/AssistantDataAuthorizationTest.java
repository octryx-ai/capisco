package ai.octryx.capisco.assistant;

import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.dataset.service.UserContextService;
import ai.octryx.capisco.tenant.*;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import java.util.*;
import java.util.concurrent.atomic.*;
import static org.junit.jupiter.api.Assertions.*;

class AssistantDataAuthorizationTest {
    @Test
    void historicalDatasetRightsRlsAndTenantBindingsAreFreshAndFailClosed() {
        var source = new DataSource();
        source.setId(2L);
        source.setTenantColumn("tenant");
        source.setTenantKeyKind("DATA_ID");
        var dataset = new Dataset();
        dataset.setId(2L);
        dataset.setName("orders");
        dataset.setDataSource(source);
        var access = new AtomicBoolean(true);
        var rls = new AtomicReference<>(List.of("score < 50"));
        var tenant = new AtomicReference<>(Set.of("3"));
        var repo =
                AssistantSelectedDataFixture.repository(
                        DatasetRepository.class, (method, args) -> dataset);
        var users =
                new UserContextService(null) {
                    @Override
                    public Set<String> getCurrentUserRoles() {
                        return Set.of("USER");
                    }

                    @Override
                    public boolean hasDatasetAccess() {
                        return access.get();
                    }

                    @Override
                    public boolean isCurrentUserAdmin() {
                        return false;
                    }

                    @Override
                    public List<String> getCurrentUserRlsClauses() {
                        return rls.get();
                    }
                };
        var tenants =
                new TenantContextService(null, null) {
                    @Override
                    public Optional<Set<String>> visibleTenantKeys(TenantKeyKind kind) {
                        return Optional.of(tenant.get());
                    }
                };
        var authorization = new AssistantDataAuthorization(repo, users, tenants);
        var historical = AssistantJson.read("{\"kind\":\"DATASET\",\"dataset\":\"orders\"}");
        ((com.fasterxml.jackson.databind.node.ObjectNode) historical)
                .put("authorizationStamp", authorization.stamp("orders"));
        assertDoesNotThrow(() -> authorization.require(historical));
        access.set(false);
        assertThrows(AccessDeniedException.class, () -> authorization.require(historical));
        access.set(true);
        rls.set(List.of("score < 20"));
        assertThrows(AccessDeniedException.class, () -> authorization.require(historical));
        rls.set(List.of("score < 50"));
        tenant.set(Set.of("7"));
        assertThrows(AccessDeniedException.class, () -> authorization.require(historical));
        tenant.set(Set.of("3"));
        source.setTenantColumn("changed_tenant");
        assertThrows(AccessDeniedException.class, () -> authorization.require(historical));
        assertThrows(
                AccessDeniedException.class,
                () -> authorization.require(AssistantJson.read("{\"dataset\":\"orders\"}")));
    }

    @Test
    void pageViewAndDatasetRightsAreCheckedBeforeHistoricalResponse() {
        var allowed = new AtomicBoolean(true);
        var datasetAccess = new AtomicBoolean(true);
        var pageAccess =
                new AppBuilderPageAccessService(null, null, null, null) {
                    @Override
                    public boolean can(Long id, Permission permission) {
                        return allowed.get();
                    }
                };
        var source = new DataSource();
        source.setId(2L);
        source.setTenantKeyKind("DATA_ID");
        var dataset = new Dataset();
        dataset.setId(2L);
        dataset.setName("orders");
        dataset.setDataSource(source);
        var repo =
                AssistantSelectedDataFixture.repository(
                        DatasetRepository.class, (method, args) -> dataset);
        var users =
                new UserContextService(null) {
                    @Override
                    public Set<String> getCurrentUserRoles() {
                        return Set.of("USER");
                    }

                    @Override
                    public boolean hasDatasetAccess() {
                        return datasetAccess.get();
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
        var tenants =
                new TenantContextService(null, null) {
                    @Override
                    public Optional<Set<String>> visibleTenantKeys(TenantKeyKind kind) {
                        return Optional.of(Set.of("3"));
                    }
                };
        var authorization = new AssistantDataAuthorization(repo, users, tenants);
        var pages =
                new AssistantPageService(null, null, pageAccess, null, null, repo) {
                    @Override
                    public Page snapshot(long id, boolean draft) {
                        return new Page(
                                18,
                                "Fixture",
                                1000,
                                "hash",
                                AssistantJson.read(
                                        "{\"containers\":[{\"components\":[{\"dataset\":2}]}]}"),
                                false,
                                1000,
                                -1);
                    }
                };
        pages.setDataAuthorization(authorization);
        var historical =
                AssistantJson.read("{\"kind\":\"DATASET\",\"dataset\":\"orders\",\"pageId\":18}");
        ((com.fasterxml.jackson.databind.node.ObjectNode) historical)
                .put("authorizationStamp", authorization.stamp("orders"));
        assertDoesNotThrow(() -> pages.requireHistorySource(historical));
        allowed.set(false);
        assertThrows(AccessDeniedException.class, () -> pages.requireHistorySource(historical));
        allowed.set(true);
        datasetAccess.set(false);
        assertThrows(AccessDeniedException.class, () -> pages.requireHistorySource(historical));
    }

    @Test
    void missingAuthorizationCannotReadRecordsOrReuseHistory() {
        AssistantConversationTest.login("alice");
        try {
            var settings =
                    AssistantSafetyTest.settings(
                            "http://localhost/v1/chat/completions",
                            "",
                            true,
                            AssistantDataModelPolicyTest.policy(""));
            var tools =
                    new AssistantTools(
                            new AssistantConversationTest.Identity(),
                            settings,
                            null,
                            new AssistantDataPolicy(settings),
                            null,
                            null,
                            null,
                            null,
                            List.of());
            var historical =
                    AssistantJson.read(
                            "{\"kind\":\"DATASET\",\"dataset\":\"orders\",\"pageId\":18,\"model\":\"default\",\"allowed"
                                    + "Models\":[\"default\"],\"authorizationStamp\":\"fixture-stamp\"}");
            assertThrows(
                    AccessDeniedException.class,
                    () -> tools.validateHistorySource(historical, "default"));
            var context =
                    new AssistantTools.Context(
                            18L,
                            false,
                            Map.of(),
                            List.of(new AssistantTools.Selection("orders", Map.of("id", 1))));
            var execution =
                    new AssistantTools.Execution(
                            context,
                            "scope",
                            new ArrayList<>(),
                            new ArrayList<>(),
                            new ArrayList<>());
            assertThrows(
                    AccessDeniedException.class,
                    () ->
                            tools.execute(
                                    "read_selection",
                                    AssistantJson.read("{\"index\":0}"),
                                    execution));
            assertTrue(execution.sources().isEmpty());
            var pageAccess =
                    new AppBuilderPageAccessService(null, null, null, null) {
                        @Override
                        public boolean can(Long id, Permission permission) {
                            return true;
                        }
                    };
            var pages = new AssistantPageService(null, null, pageAccess, null, null, null);
            assertThrows(AccessDeniedException.class, () -> pages.requireHistorySource(historical));
            assertDoesNotThrow(
                    () ->
                            pages.requireHistorySource(
                                    AssistantJson.read("{\"kind\":\"PAGE\",\"pageId\":18}")));
            var store = new AssistantRunTest().new Store();
            store.c.transcript =
                    "[{\"role\":\"assistant\",\"sources\":["
                            + AssistantJson.write(historical)
                            + "]}]";
            var calls = new AtomicInteger();
            var gateway =
                    new AssistantGateway(settings) {
                        @Override
                        public com.fasterxml.jackson.databind.JsonNode complete(
                                String model,
                                List<Map<String, Object>> messages,
                                List<Map<String, Object>> definitions) {
                            calls.incrementAndGet();
                            throw new AssertionError("Gateway must not be reached");
                        }
                    };
            var runs =
                    new AssistantRunService(
                            settings,
                            new AssistantConversationTest.Identity(),
                            store,
                            gateway,
                            tools,
                            null);
            String before = store.c.transcript;
            try {
                assertThrows(
                        AccessDeniedException.class,
                        () ->
                                runs.start(
                                        "c",
                                        "private question",
                                        "default",
                                        new AssistantTools.Context(
                                                null, false, Map.of(), List.of())));
                assertEquals(before, store.c.transcript);
                assertEquals(0, calls.get());
                tools.setDataAuthorization(
                        new AssistantDataAuthorization(null, null, null) {
                            @Override
                            public String stamp(String name) {
                                return "changed-stamp";
                            }
                        });
                assertThrows(
                        AccessDeniedException.class,
                        () ->
                                runs.start(
                                        "c",
                                        "invalid historical stamp",
                                        "default",
                                        new AssistantTools.Context(
                                                null, false, Map.of(), List.of())));
                assertEquals(before, store.c.transcript);
                assertEquals(0, calls.get());
            } finally {
                runs.close();
            }
        } finally {
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
        }
    }

    @Test
    void derivedTableCannotUseStaleSqlForSelectedRecordProvenance() {
        var selection = new AssistantTools.Selection("orders", Map.of("id", 1), "grid");
        var layout =
                AssistantJson.read(
                        "{\"queries\":[{\"name\":\"child\",\"datasetId\":2,\"sql\":\"SELECT * FROM"
                            + " stale_table\",\"derive\":{\"from\":\"source\"}}],\"containers\":[{\"components\":[{\"id\""
                                    + ":\"grid\",\"type\":\"aggrid\",\"properties\":{\"queryName\":\"child\"}}]}]}");
        assertThrows(
                AccessDeniedException.class,
                () -> AssistantRecords.selectedTableQuery(layout, selection, 2, "orders"));
        ((com.fasterxml.jackson.databind.node.ObjectNode) layout.path("queries").get(0))
                .remove("derive");
        assertEquals(
                "SELECT * FROM stale_table",
                AssistantRecords.selectedTableQuery(layout, selection, 2, "orders"));
    }

    @Test
    void sourceChecksSuspendLongReadPersistenceContext() throws Exception {
        for (var method :
                List.of(
                        AssistantDataAuthorization.class.getMethod("stamp", String.class),
                        AssistantDataAuthorization.class.getMethod(
                                "require", com.fasterxml.jackson.databind.JsonNode.class),
                        AssistantPageService.class.getMethod(
                                "requireHistorySource",
                                com.fasterxml.jackson.databind.JsonNode.class))) {
            var tx =
                    method.getAnnotation(
                            org.springframework.transaction.annotation.Transactional.class);
            assertNotNull(tx);
            assertTrue(tx.readOnly());
            assertEquals(
                    org.springframework.transaction.annotation.Propagation.REQUIRES_NEW,
                    tx.propagation());
        }
    }
}
