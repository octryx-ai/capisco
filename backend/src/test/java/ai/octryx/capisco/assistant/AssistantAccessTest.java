package ai.octryx.capisco.assistant;

import org.junit.jupiter.api.*;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.context.annotation.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.orm.jpa.*;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.access.AccessDeniedException;
import ai.octryx.capisco.tenant.*;
import ai.octryx.capisco.user.*;
import ai.octryx.capisco.group.GroupRepository;
import jakarta.persistence.EntityManagerFactory;
import javax.sql.DataSource;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(AssistantAccessTest.Config.class)
class AssistantAccessTest {
    static final Set<String> ALL = Set.of("default", "reasoning", "fast", "local");

    static class Tenants extends TenantContextService {
        volatile List<Long> groups = List.of(11L, 12L);

        Tenants() {
            super(null, null);
        }

        public void setGroups(List<Long> value) {
            groups = value;
        }

        @Override
        public Optional<User> getCurrentUser() {
            var u = new User();
            u.setId(1L);
            u.setUsername("alice");
            u.setActive(true);
            u.setRoles(Set.of("USER"));
            return Optional.of(u);
        }

        @Override
        public List<Long> currentGroupIds() {
            return groups;
        }

        @Override
        public TenantScopeSnapshot visibleTenantScope() {
            return TenantScopeSnapshot.allTenants();
        }
    }

    @SuppressWarnings("unchecked")
    static <T> T exists(Class<T> type) {
        return (T)
                java.lang.reflect.Proxy.newProxyInstance(
                        type.getClassLoader(),
                        new Class[] {type},
                        (p, m, args) -> {
                            if (m.getName().equals("existsById")) return true;
                            throw new UnsupportedOperationException(m.getName());
                        });
    }

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    @EnableJpaRepositories(basePackageClasses = AssistantConversationRepository.class)
    static class Config {
        @Bean
        DataSource ds() {
            return new DriverManagerDataSource(
                    "jdbc:h2:mem:assistant-access;DB_CLOSE_DELAY=-1", "sa", "");
        }

        @Bean
        LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan("ai.octryx.capisco.assistant");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return f;
        }

        @Bean
        PlatformTransactionManager transactionManager(EntityManagerFactory f) {
            return new JpaTransactionManager(f);
        }

        @Bean
        Tenants tenants() {
            return new Tenants();
        }

        @Bean
        AssistantAccess access(
                AssistantAccessPolicyRepository r, Tenants t, PlatformTransactionManager tx) {
            return new AssistantAccess(
                    r,
                    t,
                    exists(UserRepository.class),
                    exists(GroupRepository.class),
                    new AssistantModelCatalog(String.join(",", ALL)),
                    tx);
        }

        @Bean
        Identity identity(Tenants t) {
            return new Identity(t);
        }

        @Bean
        AssistantSettings settings() {
            return AssistantSafetyTest.settings(
                    "http://localhost/v1/chat/completions", "", true, "{}");
        }

        @Bean
        AssistantConversationStore store(
                AssistantConversationRepository r, AssistantIdentity i, AssistantSettings s) {
            return new AssistantConversationStore(r, i, s, null);
        }
    }

    static class Identity extends AssistantIdentity {
        final CountDownLatch rejected = new CountDownLatch(1);

        Identity(Tenants t) {
            super(t);
        }

        @Override
        public String selectModel(String alias) {
            try {
                return super.selectModel(alias);
            } catch (AccessDeniedException e) {
                rejected.countDown();
                throw e;
            }
        }
    }

    @Autowired AssistantAccess access;
    @Autowired Identity identity;
    @Autowired AssistantAccessPolicyRepository repository;
    @Autowired AssistantConversationRepository conversations;
    @Autowired AssistantConversationStore store;
    @Autowired AssistantSettings settings;
    @Autowired Tenants tenants;

    @BeforeEach
    void setup() {
        repository.deleteAll();
        conversations.deleteAll();
        tenants.setGroups(List.of(11L, 12L));
        login();
    }

    static void login() {
        SecurityContextHolder.getContext()
                .setAuthentication(new TestingAuthenticationToken("alice", null, "ROLE_USER"));
    }

    @AfterEach
    void cleanup() {
        SecurityContextHolder.clearContext();
    }

    static AssistantAccess.Rule allow(String type, long id, String... models) {
        return new AssistantAccess.Rule(type, id, "ALLOW", List.of(models));
    }

    static AssistantAccess.Rule deny(String type, long id) {
        return new AssistantAccess.Rule(type, id, "DENY", List.of());
    }

    static AssistantAccess.Configuration config(long revision, AssistantAccess.Rule... rules) {
        return new AssistantAccess.Configuration(
                revision, List.of(rules), "default", "fast", null, null);
    }

    @Test
    void noGrantAndEveryMatchingDenyWinIncludingMultipleGroups() {
        assertFalse(access.effective().allowed());
        assertThrows(AccessDeniedException.class, identity::requireAccess);
        var grants = config(0, allow("GROUP", 11, "default"), allow("GROUP", 12, "reasoning"));
        var e = AssistantAccess.evaluate(grants, 1L, Set.of(11L, 12L), false, ALL);
        assertEquals(
                List.of("default", "reasoning"),
                e.models().stream().map(AssistantModelCatalog.Model::alias).toList());
        assertFalse(
                AssistantAccess.evaluate(
                                config(0, allow("GROUP", 11, "default"), deny("USER", 1)),
                                1L,
                                Set.of(11L),
                                true,
                                ALL)
                        .allowed());
        assertFalse(
                AssistantAccess.evaluate(
                                config(0, allow("USER", 1, "fast"), deny("GROUP", 12)),
                                1L,
                                Set.of(12L),
                                true,
                                ALL)
                        .allowed());
        assertFalse(AssistantAccess.evaluate(grants, 2L, Set.of(13L), false, ALL).allowed());
    }

    @Test
    void individualModelsRestrictGroupGrantsAndNeverExpandServerRoutes() {
        var c = config(0, allow("USER", 1, "local"), allow("GROUP", 11, "fast", "default"));
        var e = AssistantAccess.evaluate(c, 1L, Set.of(11L), false, ALL);
        assertEquals("local", e.defaultModel());
        assertEquals(1, e.models().size());
        assertFalse(AssistantAccess.evaluate(c, 1L, Set.of(11L), false, Set.of()).allowed());
        assertEquals(
                "fast",
                AssistantAccess.evaluate(
                                config(0, allow("USER", 1, "default", "fast")),
                                1L,
                                Set.of(),
                                true,
                                ALL)
                        .defaultModel());
        assertThrows(
                IllegalArgumentException.class,
                () -> new AssistantModelCatalog("provider/model-x"));
    }

    @Test
    void persistentPolicyRejectsSpoofingDuplicatesAndStaleUpdate() {
        var saved = access.update(config(0, allow("USER", 1, "default", "local")), "admin");
        assertEquals(1, saved.revision());
        assertEquals("admin", access.configuration().updatedBy());
        assertNotNull(access.configuration().updatedAt());
        assertEquals("local", identity.selectModel("local"));
        assertThrows(AccessDeniedException.class, () -> identity.selectModel("fast"));
        assertThrows(
                AccessDeniedException.class, () -> identity.selectModel("provider/private-route"));
        assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> access.update(config(0), "admin"));
        assertThrows(
                IllegalArgumentException.class,
                () -> access.update(config(1, allow("USER", 1, "unknown")), "admin"));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        access.update(
                                config(1, allow("USER", 1, "default"), deny("USER", 1)), "admin"));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        access.update(
                                config(
                                        1,
                                        new AssistantAccess.Rule(
                                                null, 1L, "ALLOW", List.of("default"))),
                                "admin"));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        access.update(
                                config(1, new AssistantAccess.Rule("USER", 1L, null, List.of())),
                                "admin"));
        assertEquals(1, access.configuration().revision());
    }

    @Test
    void policyRevisionAndGroupRemovalInvalidatePrivateHistory() {
        access.update(config(0, allow("GROUP", 11, "default")), "admin");
        var c = store.create();
        String scope = identity.scope();
        tenants.setGroups(List.of(12L));
        assertThrows(AccessDeniedException.class, () -> store.get(c.id));
        tenants.setGroups(List.of(11L, 12L));
        access.update(config(1, allow("USER", 1, "default")), "admin");
        assertNotEquals(scope, identity.scope());
        assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> store.get(c.id));
        assertTrue(store.list().isEmpty());
    }

    @Test
    void unrelatedPolicyUpdatesPreserveHistoryButRegrantDoesNotResurrectOldScope() {
        access.update(config(0, allow("USER", 1, "default")), "admin");
        var c = store.create();
        String original = identity.scope();
        access.update(config(1, allow("USER", 1, "default"), allow("USER", 2, "local")), "admin");
        assertEquals(original, identity.scope());
        assertEquals(c.id, store.get(c.id).id);
        access.update(config(2, deny("USER", 1), allow("USER", 2, "local")), "admin");
        access.update(config(3, allow("USER", 1, "default"), allow("USER", 2, "local")), "admin");
        assertNotEquals(original, identity.scope());
        assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> store.get(c.id));
        store.delete(c.id);
        assertFalse(conversations.existsById(c.id));
    }

    @Test
    void modelProvenancePersistsAndRevocationDuringGatewayPreventsToolsAndAnswer()
            throws Exception {
        access.update(config(0, allow("USER", 1, "default", "local")), "admin");
        var c = store.create();
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var exited = new CountDownLatch(1);
        var toolsExecuted = new java.util.concurrent.atomic.AtomicInteger();
        var tool =
                new AssistantTools.Tool() {
                    public String name() {
                        return "test_tool";
                    }

                    public String description() {
                        return "fixture";
                    }

                    public String parameters() {
                        return "{\"type\":\"object\"}";
                    }

                    public boolean available() {
                        return true;
                    }

                    public Object execute(
                            com.fasterxml.jackson.databind.JsonNode args,
                            AssistantTools.Execution e) {
                        toolsExecuted.incrementAndGet();
                        return Map.of();
                    }
                };
        var tools =
                new AssistantTools(
                        identity,
                        settings,
                        null,
                        new AssistantDataPolicy(settings),
                        null,
                        null,
                        null,
                        null,
                        List.of(tool));
        var gateway =
                new AssistantGateway(settings) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model, List<Map<String, Object>> m, List<Map<String, Object>> t)
                            throws InterruptedException {
                        assertEquals("local", model);
                        entered.countDown();
                        release.await();
                        exited.countDown();
                        return AssistantJson.read(
                                "{\"tool_calls\":[{\"id\":\"x\",\"type\":\"function\",\"function\":{\"name\":\"test_tool\",\"arguments\":\"{}\"}}]}");
                    }
                };
        var runs = new AssistantRunService(settings, identity, store, gateway, tools, null);
        try {
            var r =
                    runs.start(
                            c.id,
                            "fixture",
                            "local",
                            new AssistantTools.Context(null, false, Map.of(), List.of()));
            assertEquals("local", ((AssistantModelCatalog.Model) r.get("model")).alias());
            assertTrue(entered.await(2, TimeUnit.SECONDS));
            access.update(config(1, allow("USER", 1, "default")), "admin");
            release.countDown();
            assertTrue(exited.await(2, TimeUnit.SECONDS));
            assertTrue(identity.rejected.await(2, TimeUnit.SECONDS));
            assertEquals(0, toolsExecuted.get());
            var transcript =
                    AssistantJson.array(conversations.findById(c.id).orElseThrow().transcript);
            assertEquals(1, transcript.size());
            assertEquals("local", transcript.get(0).path("model").path("alias").asText());
            assertThrows(
                    org.springframework.web.server.ResponseStatusException.class,
                    () -> runs.get(String.valueOf(r.get("id"))));
        } finally {
            release.countDown();
            runs.close();
        }
        var fresh = store.create();
        var simple =
                new AssistantGateway(settings) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model,
                            List<Map<String, Object>> m,
                            List<Map<String, Object>> t) {
                        return AssistantJson.read("{\"content\":\"synthetic answer\"}");
                    }
                };
        var next = new AssistantRunService(settings, identity, store, simple, tools, null);
        try {
            var r =
                    next.start(
                            fresh.id,
                            "normal",
                            "default",
                            new AssistantTools.Context(null, false, Map.of(), List.of()));
            long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
            while (!"COMPLETED".equals(next.get(String.valueOf(r.get("id"))).get("status"))
                    && System.nanoTime() < end) Thread.sleep(5);
            var history = AssistantJson.array(store.get(fresh.id).transcript);
            assertEquals(2, history.size());
            assertEquals("default", history.get(1).path("model").path("alias").asText());
            assertEquals("Default model", history.get(1).path("model").path("label").asText());
        } finally {
            next.close();
        }
    }
}
