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
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import jakarta.persistence.EntityManagerFactory;
import javax.sql.DataSource;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(AssistantConversationTest.Config.class)
class AssistantConversationTest {
    static class Identity extends AssistantIdentity {
        volatile String scopeRevision = "initial";

        Identity() {
            super(null);
        }

        @Override
        public org.springframework.security.core.Authentication authentication() {
            var a = SecurityContextHolder.getContext().getAuthentication();
            if (a == null)
                throw new org.springframework.security.access.AccessDeniedException(
                        "assistant.identityRequired");
            return a;
        }

        @Override
        public String scope() {
            return owner() + ":" + scopeRevision;
        }
    }

    @Configuration
    @EnableTransactionManagement
    @EnableJpaRepositories(basePackageClasses = AssistantConversationRepository.class)
    static class Config {
        @Bean
        DataSource dataSource() {
            return new DriverManagerDataSource(
                    "jdbc:h2:mem:assistant-private;DB_CLOSE_DELAY=-1", "sa", "");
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
        AssistantDataPolicyScope dataPolicyScope(
                AssistantDataPolicyEpochRepository r, PlatformTransactionManager manager) {
            return new AssistantDataPolicyScope(r, manager);
        }

        @Bean
        AssistantAccess access() {
            return new AssistantAccess(null, null, null, null, null, null) {
                @Override
                public void requireAccess() {}
            };
        }

        @Bean
        Identity identity() {
            return new Identity();
        }

        @Bean
        AssistantSettings settings() {
            return AssistantSafetyTest.settings(
                    "http://localhost/v1/chat/completions", "", true, "{}");
        }

        @Bean(name = "datasetAllowed")
        java.util.concurrent.atomic.AtomicBoolean datasetAllowed() {
            return new java.util.concurrent.atomic.AtomicBoolean(true);
        }

        @Bean
        java.util.concurrent.atomic.AtomicBoolean pageAllowed() {
            return new java.util.concurrent.atomic.AtomicBoolean(true);
        }

        @Bean
        AssistantConversationStore store(
                AssistantConversationRepository r,
                Identity i,
                AssistantSettings s,
                @org.springframework.beans.factory.annotation.Qualifier("pageAllowed")
                        java.util.concurrent.atomic.AtomicBoolean pageAllowed,
                @org.springframework.beans.factory.annotation.Qualifier("datasetAllowed")
                        java.util.concurrent.atomic.AtomicBoolean datasetAllowed) {
            return new AssistantConversationStore(
                    r,
                    i,
                    s,
                    new AssistantPageService(null, null, null, null, null, null) {
                        @Override
                        public void requireHistorySource(
                                com.fasterxml.jackson.databind.JsonNode source) {
                            if (!pageAllowed.get()
                                    || "DATASET".equals(source.path("kind").asText())
                                            && !datasetAllowed.get())
                                throw new org.springframework.security.access.AccessDeniedException(
                                        "assistant.scopeChanged");
                        }
                    });
        }
    }

    @Autowired AssistantConversationStore store;
    @Autowired AssistantConversationRepository repository;
    @Autowired Identity identity;

    @Autowired
    @org.springframework.beans.factory.annotation.Qualifier("pageAllowed")
    java.util.concurrent.atomic.AtomicBoolean pageAllowed;

    @Autowired
    @org.springframework.beans.factory.annotation.Qualifier("datasetAllowed")
    java.util.concurrent.atomic.AtomicBoolean datasetAllowed;

    static void login(String user) {
        SecurityContextHolder.getContext()
                .setAuthentication(new TestingAuthenticationToken(user, null, "ROLE_USER"));
    }

    @BeforeEach
    void setup() {
        repository.deleteAll();
        identity.scopeRevision = "initial";
        pageAllowed.set(true);
        datasetAllowed.set(true);
        login("alice");
    }

    @AfterEach
    void cleanup() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void privatePersistedHistoryNeverCrossesOwnerOrScope() {
        var c = store.create();
        store.append(c.id, Map.of("role", "user", "text", "private fixture"));
        assertTrue(store.get(c.id).transcript.contains("private fixture"));
        login("bob");
        assertTrue(store.list().isEmpty());
        assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> store.get(c.id));
        assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> store.delete(c.id));
        login("alice");
        identity.scopeRevision = "revoked";
        assertTrue(store.list().isEmpty());
        assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> store.get(c.id));
    }

    @Test
    void expiryAndExplicitDeletionRemoveHistory() {
        var c = store.create();
        c.expiresAt = Instant.now().minusSeconds(1);
        repository.saveAndFlush(c);
        assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> store.get(c.id));
        store.purge();
        assertEquals(0, repository.count());
        var next = store.create();
        store.append(next.id, Map.of("text", "delete this"));
        store.delete(next.id);
        assertEquals(0, repository.count());
    }

    @Test
    void revokedPageCannotBeReplayedOrStoredAfterGatewayCompletion() {
        var c = store.create();
        var reply =
                Map.of(
                        "role",
                        "assistant",
                        "text",
                        "page evidence",
                        "sources",
                        List.of(Map.of("kind", "PAGE", "pageId", 1, "draft", false)));
        store.append(c.id, reply);
        pageAllowed.set(false);
        assertThrows(
                org.springframework.security.access.AccessDeniedException.class,
                () -> store.get(c.id));
        store.delete(c.id);
        assertFalse(
                repository.existsById(c.id),
                "An owner can delete history even after page access is revoked");
        var empty = repository.saveAndFlush(newConversation());
        assertThrows(
                org.springframework.security.access.AccessDeniedException.class,
                () -> store.append(empty.id, reply));
        assertEquals("[]", repository.findById(empty.id).orElseThrow().transcript);
    }

    private AssistantConversation newConversation() {
        var c = new AssistantConversation();
        c.id = UUID.randomUUID().toString();
        c.owner = "alice";
        c.scope = "alice:initial";
        c.createdAt = Instant.now();
        c.expiresAt = c.createdAt.plusSeconds(3600);
        return c;
    }

    @Test
    void concurrentAppendsPreserveBothMessages() throws Exception {
        var c = store.create();
        var pool = Executors.newFixedThreadPool(2);
        var barrier = new CountDownLatch(1);
        try {
            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                int n = i;
                futures.add(
                        pool.submit(
                                () -> {
                                    login("alice");
                                    try {
                                        barrier.await();
                                        store.append(c.id, Map.of("text", "message " + n));
                                    } catch (InterruptedException e) {
                                        Thread.currentThread().interrupt();
                                    } finally {
                                        SecurityContextHolder.clearContext();
                                    }
                                }));
            }
            barrier.countDown();
            for (var future : futures) future.get(5, TimeUnit.SECONDS);
            assertEquals(2, AssistantJson.array(store.get(c.id).transcript).size());
        } finally {
            pool.shutdownNow();
        }
    }

    @Autowired AssistantDataPolicyScope dataPolicyScope;
    @Autowired AssistantDataPolicyEpochRepository dataPolicyEpochs;
    @Autowired PlatformTransactionManager policyTransactions;

    @Test
    void dataPolicyStampSurvivesRestartAndRegrantDoesNotResurrectScope() {
        String first = dataPolicyScope.token("projection-A-models-user");
        assertEquals(
                first,
                new AssistantDataPolicyScope(dataPolicyEpochs, policyTransactions)
                        .token("projection-A-models-user"));
        String revoked = dataPolicyScope.token("empty-policy");
        assertNotEquals(first, revoked);
        String regranted = dataPolicyScope.token("projection-A-models-user");
        assertNotEquals(first, regranted);
        assertNotEquals(revoked, regranted);
        assertEquals(regranted, dataPolicyScope.token("projection-A-models-user"));
    }

    @Test
    void datasetHistoryRevocationIsNotSkippedAfterPageEvidenceFromTheSamePage() {
        var c = store.create();
        store.append(
                c.id,
                Map.of(
                        "role",
                        "assistant",
                        "text",
                        "derived record text",
                        "sources",
                        List.of(
                                Map.of("kind", "PAGE", "pageId", 18),
                                Map.of("kind", "DATASET", "pageId", 18, "dataset", "orders"))));
        assertDoesNotThrow(() -> store.get(c.id));
        datasetAllowed.set(false);
        assertThrows(
                org.springframework.security.access.AccessDeniedException.class,
                () -> store.get(c.id));
    }
}
