package ai.octryx.capisco.messaging.records;

import ai.octryx.capisco.moduleapi.messaging.ModuleRecords.StoredRecord;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import javax.sql.DataSource;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(ModuleRecordStoreTest.Config.class)
class ModuleRecordStoreTest {

    @Configuration
    @EnableTransactionManagement
    @EnableJpaRepositories(basePackageClasses = ModuleRecordRepository.class)
    @Import(ModuleRecordStore.class)
    static class Config {
        @Bean DataSource dataSource() {
            return new DriverManagerDataSource("jdbc:h2:mem:records-" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1", "sa", "");
        }

        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan("ai.octryx.capisco.messaging.records");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return f;
        }

        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory f) { return new JpaTransactionManager(f); }

        @Bean ObjectMapper objectMapper() { return new ObjectMapper(); }
    }

    @Autowired ModuleRecordStore records;

    @Test
    @DisplayName("A key is stored once, also when two callers insert it at the same time")
    void insertOnce() throws Exception {
        assertTrue(records.insert("intake", "a/1", 7L, "RECEIVED", Map.of("uid", 1)));
        assertFalse(records.insert("intake", "a/1", 7L, "RECEIVED", Map.of("uid", 2)));
        assertEquals(1, records.find("intake", "a/1").orElseThrow().data().get("uid"));

        var pool = Executors.newFixedThreadPool(4);
        Callable<Boolean> race = () -> records.insert("intake", "a/2", 7L, "RECEIVED", Map.of());
        long stored = pool.invokeAll(java.util.List.of(race, race, race, race)).stream().filter(f -> {
            try {
                return f.get();
            } catch (Exception e) {
                return false;
            }
        }).count();
        pool.shutdown();
        assertEquals(1, stored);
    }

    @Test
    @DisplayName("A replace with an old version is refused, so two workers cannot both claim a record")
    void optimisticReplace() {
        StoredRecord first = records.put("work", "job", null, "OPEN", Map.of("n", 1));
        assertTrue(records.replace("work", "job", first.version(), "CLAIMED", Map.of("n", 2)));
        assertFalse(records.replace("work", "job", first.version(), "CLAIMED", Map.of("n", 3)));
        StoredRecord now = records.find("work", "job").orElseThrow();
        assertEquals("CLAIMED", now.state());
        assertEquals(2, now.data().get("n"));
    }

    @Test
    @DisplayName("Lists by state oldest first, newest first overall, and purges old records")
    void listAndPurge() {
        records.put("diag", "1", null, "POLL", Map.of());
        records.put("diag", "2", null, "SEND", Map.of());
        records.put("diag", "3", null, "POLL", Map.of());
        assertEquals(java.util.List.of("1", "3"), records.list("diag", "POLL", 10).stream().map(StoredRecord::key).toList());
        assertEquals("3", records.latest("diag", 1).getFirst().key());
        assertEquals(3, records.purge("diag", Instant.now().plusSeconds(5)));
        assertTrue(records.latest("diag", 10).isEmpty());
    }

    @Test
    @DisplayName("Invalid collection names and keys are refused")
    void refusesInvalidNames() {
        assertThrows(IllegalArgumentException.class, () -> records.put("Bad Name", "k", null, null, Map.of()));
        assertThrows(IllegalArgumentException.class, () -> records.put("ok", "line\nbreak", null, null, Map.of()));
        assertThrows(IllegalArgumentException.class, () -> records.put("ok", "", null, null, Map.of()));
    }
}
