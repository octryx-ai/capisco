package ai.octryx.capisco.messaging.inbound;

import ai.octryx.capisco.environment.EnvironmentVariableService;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import javax.sql.DataSource;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(InboundRuntimeTest.Config.class)
class InboundRuntimeTest {

    @Configuration
    @EnableTransactionManagement
    @EnableJpaRepositories(basePackageClasses = InboundAccountRepository.class)
    static class Config {
        @Bean DataSource dataSource() {
            return new DriverManagerDataSource("jdbc:h2:mem:inbound-" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1", "sa", "");
        }

        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan("ai.octryx.capisco.messaging.inbound");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return f;
        }

        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory f) { return new JpaTransactionManager(f); }
        @Bean ScriptedAdapter scriptedAdapter() { return new ScriptedAdapter(); }
        @Bean InboundAdapters inboundAdapters(ScriptedAdapter adapter) { return InboundAdapters.of(List.of(adapter)); }
        @Bean InboundAccounts inboundAccounts(InboundAccountRepository accounts, InboundCursorRepository cursors,
                                              InboundAdapters adapters) {
            return new InboundAccounts(accounts, cursors, adapters, new ObjectMapper());
        }
    }

    /** Variables as the store would resolve them; the secret value lives only here. */
    static class Variables extends EnvironmentVariableService {
        Variables() {
            super(null);
        }

        @Override
        public String resolve(String text) {
            return text == null ? null : text.replace("${MAIL_PASSWORD}", "s3cret");
        }
    }

    @Autowired InboundAccountRepository accounts;
    @Autowired InboundCursorRepository cursors;
    @Autowired InboundAccounts administration;
    @Autowired InboundAdapters adapters;
    @Autowired ScriptedAdapter adapter;
    @Autowired PlatformTransactionManager transactions;

    final Instant start = Instant.parse("2026-12-01T08:00:00Z");

    @BeforeEach
    void clean() {
        accounts.findAll().forEach(a -> administration.delete(a.getId()));
        adapter.opens = adapter.polls = adapter.closes = adapter.failOpens = adapter.failPolls = 0;
        adapter.passwordsSeen.clear();
    }

    InboundRuntime instance(Instant at) {
        var runtime = new InboundRuntime(accounts, administration, adapters, cursors, new Variables(), transactions,
                90, 30, 1800, 1);
        runtime.useForTests(Runnable::run, Clock.fixed(at, ZoneOffset.UTC));
        return runtime;
    }

    long account() {
        return administration.create(new InboundAccounts.AccountRequest("scripted", "Support inbox", 1L, 10L, true,
                Map.of("host", "mail.example.test", "password", "${MAIL_PASSWORD}")), "admin").getId();
    }

    InboundAccount reload(long id) {
        return accounts.findById(id).orElseThrow();
    }

    @Test
    @DisplayName("Start, poll at the interval, resolve secrets on use and keep the cursor")
    void lifecycle() {
        long id = account();
        var runtime = instance(start);
        runtime.runOnce();
        assertEquals(1, adapter.opens);
        assertTrue(runtime.holds(id));
        assertEquals(AdapterHealth.RUNNING, reload(id).getHealth());
        assertEquals(List.of("s3cret"), adapter.passwordsSeen);
        assertEquals("${MAIL_PASSWORD}", administration.settingsOf(reload(id)).get("password"),
                "only the reference is stored");
        assertEquals("INBOX", administration.settingsOf(reload(id)).get("folder"), "the default is filled in");

        runtime.runOnce();
        assertEquals(1, adapter.polls);
        runtime.runOnce();
        assertEquals(1, adapter.polls, "not due before the poll interval");
        runtime.useForTests(Runnable::run, Clock.fixed(start.plusSeconds(61), ZoneOffset.UTC));
        runtime.runOnce();
        assertEquals(2, adapter.polls);
        assertEquals(4, reload(id).getReceivedTotal());
        assertEquals("4", cursors.findByAccountIdAndCursorKey(id, "seen").orElseThrow().getCursorValue());
        runtime.shutdown();
        assertEquals(1, adapter.closes);
        assertNull(reload(id).getLeaseOwner(), "a clean shutdown releases the lease");
    }

    @Test
    @DisplayName("Each account polls at its own interval, and the connection test resolves its secrets")
    void accountIntervalAndTest() {
        long id = administration.create(new InboundAccounts.AccountRequest("scripted", "Fast inbox", 1L, 10L, true,
                Map.of("host", "mail.example.test", "password", "${MAIL_PASSWORD}", "interval", "5")), "admin").getId();
        var runtime = instance(start);
        runtime.runOnce();
        runtime.runOnce();
        assertEquals(1, adapter.polls);
        runtime.useForTests(Runnable::run, Clock.fixed(start.plusSeconds(6), ZoneOffset.UTC));
        runtime.runOnce();
        assertEquals(2, adapter.polls, "due after the account's 5 seconds, not the adapter's 60");
        var check = runtime.test(id);
        assertTrue(check.ok());
        assertEquals(List.of("password resolved"), check.details());
        runtime.shutdown();
    }

    @Test
    @DisplayName("Only the lease holder reads an account; another instance takes over when the lease expires")
    void leasePerAccount() {
        long id = account();
        var first = instance(start);
        first.runOnce();
        var second = instance(start.plusSeconds(10));
        second.runOnce();
        assertFalse(second.holds(id));
        assertEquals(1, adapter.opens);

        var later = instance(start.plusSeconds(91));
        later.runOnce();
        assertTrue(later.holds(id), "the first instance stopped renewing");
        first.useForTests(Runnable::run, Clock.fixed(start.plusSeconds(92), ZoneOffset.UTC));
        first.runOnce();
        assertFalse(first.holds(id), "the old holder closes its session after losing the lease");
        assertEquals(1, adapter.closes);
    }

    @Test
    @DisplayName("A failed poll closes the session and backs off; failed starts double the wait")
    void backoff() {
        long id = account();
        var runtime = instance(start);
        runtime.runOnce();
        adapter.failPolls = 1;
        runtime.runOnce();
        InboundAccount failed = reload(id);
        assertEquals(AdapterHealth.BACKOFF, failed.getHealth());
        assertEquals(1, failed.getConsecutiveFailures());
        assertEquals(start.plusSeconds(30), failed.getNextAttemptAt());
        assertTrue(failed.getLastError().contains("connection reset"));
        assertNull(failed.getLeaseOwner());
        assertEquals(1, adapter.closes);
        assertFalse(runtime.holds(id));

        adapter.failOpens = 1;
        runtime.useForTests(Runnable::run, Clock.fixed(start.plusSeconds(10), ZoneOffset.UTC));
        runtime.runOnce();
        assertEquals(1, adapter.opens, "no new start during the backoff");
        runtime.useForTests(Runnable::run, Clock.fixed(start.plusSeconds(31), ZoneOffset.UTC));
        runtime.runOnce();
        assertEquals(2, reload(id).getConsecutiveFailures());
        assertEquals(start.plusSeconds(31 + 60), reload(id).getNextAttemptAt());
        runtime.useForTests(Runnable::run, Clock.fixed(start.plusSeconds(92), ZoneOffset.UTC));
        runtime.runOnce();
        assertTrue(runtime.holds(id));
        assertEquals(AdapterHealth.RUNNING, reload(id).getHealth());
    }

    @Test
    @DisplayName("Stopping an account closes its session and releases the lease; a missing adapter shows as unavailable")
    void stopAndUnavailable() {
        long id = account();
        var runtime = instance(start);
        runtime.runOnce();
        administration.setEnabled(id, false);
        runtime.runOnce();
        assertFalse(runtime.holds(id));
        assertEquals(1, adapter.closes);
        assertEquals(AdapterHealth.STOPPED, reload(id).getHealth());
        assertNull(reload(id).getLeaseOwner());

        InboundAccount orphan = reload(id);
        orphan.setAdapterType("uninstalled");
        orphan.setEnabled(true);
        accounts.save(orphan);
        runtime.runOnce();
        assertEquals(AdapterHealth.UNAVAILABLE, reload(id).getHealth());
    }

    @Test
    @DisplayName("Account settings follow the adapter form; a secret must be a variable reference")
    void settingsValidation() {
        assertThrows(IllegalArgumentException.class, () -> administration.create(new InboundAccounts.AccountRequest(
                "scripted", "x", null, 10L, false, Map.of("host", "h", "password", "plain-secret")), "admin"));
        assertThrows(IllegalArgumentException.class, () -> administration.create(new InboundAccounts.AccountRequest(
                "scripted", "x", null, 10L, false, Map.of("password", "${P}")), "admin"));
        assertThrows(IllegalArgumentException.class, () -> administration.create(new InboundAccounts.AccountRequest(
                "scripted", "x", null, 10L, false, Map.of("host", "h", "password", "${P}", "port", "1")), "admin"));
        assertThrows(IllegalArgumentException.class, () -> administration.create(new InboundAccounts.AccountRequest(
                "scripted", "x", null, 10L, false, Map.of("host", "h", "password", "${P}", "folder", "Trash")), "admin"));
        assertThrows(IllegalArgumentException.class, () -> administration.create(new InboundAccounts.AccountRequest(
                "unknown", "x", null, 10L, false, Map.of()), "admin"));
    }
}
