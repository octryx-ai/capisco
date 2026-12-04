package ai.octryx.capisco.design;

import ai.octryx.capisco.audit.service.AuditTrailService;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import javax.sql.DataSource;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

/** Opt-in disposable real PostgreSQL. Never uses production or existing application data. */
@EnabledIfEnvironmentVariable(
        named = "CAPISCO_INSTANCE_DESIGN_TEST_URL",
        matches = "jdbc:postgresql://127\\.0\\.0\\.1:15439/designqa")
class InstanceDesignPostgresTest {
    static AnnotationConfigApplicationContext context;
    @Configuration @EnableMethodSecurity @EnableTransactionManagement
    static class Config {
        @Bean DataSource dataSource(){
            return new DriverManagerDataSource(
                    System.getenv("CAPISCO_INSTANCE_DESIGN_TEST_URL"), "fixture", "fixture");
        }
        @Bean JdbcTemplate jdbcTemplate(DataSource ds){return new JdbcTemplate(ds);}
        @Bean DataSourceTransactionManager transactionManager(DataSource ds){return new DataSourceTransactionManager(ds);}

        @Bean
        LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var emf = new LocalContainerEntityManagerFactoryBean();
            emf.setDataSource(ds);
            emf.setPackagesToScan("ai.octryx.capisco.design");
            emf.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            emf.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "update"));
            return emf;
        }

        @Bean
        InstanceDesignController controller(JdbcTemplate jdbc) {
            return new InstanceDesignController(
                    jdbc,
                    new AuditTrailService(null, null) {
                        @Override
                        public void record(String a, String b, String c, String d) {}
                    });
        }
    }

    static void login(String role) {
        SecurityContextHolder.getContext()
                .setAuthentication(
                        new UsernamePasswordAuthenticationToken(
                                "fixture",
                                null,
                                List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    @BeforeAll static void setup() throws Exception {
        context=new AnnotationConfigApplicationContext(Config.class);
        context.getBean(JdbcTemplate.class).update("DELETE FROM instance_design WHERE id=1");
        new InstanceDesignInitializer(context.getBean(JdbcTemplate.class)).run(null);
    }
    @AfterAll static void close(){context.close();SecurityContextHolder.clearContext();}
    @Test void schemaSeedSaveAuthConcurrencyAndRestartPersistence() throws Exception {
        var jdbc=context.getBean(JdbcTemplate.class);var controller=context.getBean(InstanceDesignController.class);
        login("ADMIN");
        assertEquals(0L,controller.read().revision());assertEquals(Map.of(),controller.read().tokens());
        // Hand-written schema script upgrades an ORM-initialized schema without replacing its
        // singleton.
        new ResourceDatabasePopulator(new ClassPathResource("schema/instance_design.sql"))
                .execute(context.getBean(DataSource.class));
        jdbc.update(
                "UPDATE instance_design SET tokens=? WHERE id=1",
                "{\"futureToken\":{\"version\":3}}");
        assertEquals(
                400,
                controller
                        .save(
                                new InstanceDesignController.DesignPayload(
                                        Map.of("headerBackground", "#oops"), 0L))
                        .getStatusCode()
                        .value());
        assertEquals(0L, controller.read().revision());
        login("USER");
        assertNotNull(controller.read());
        assertThrows(
                org.springframework.security.access.AccessDeniedException.class,
                () ->
                        controller.save(
                                new InstanceDesignController.DesignPayload(
                                        Map.of("headerBackground", "#123456"), 0L)));
        login("ADMIN");
        assertEquals(
                200,
                controller
                        .save(
                                new InstanceDesignController.DesignPayload(
                                        Map.of("headerBackground", "#123456"), 0L))
                        .getStatusCode()
                        .value());
        assertEquals(Map.of("version", 3), controller.read().tokens().get("futureToken"));
        var barrier=new CountDownLatch(1);var executor=Executors.newFixedThreadPool(2);
        try {
            var a =
                    executor.submit(
                            () -> {
                                login("ADMIN");
                                barrier.await();
                                return controller
                                        .save(
                                                new InstanceDesignController.DesignPayload(
                                                        Map.of("sidebarBackground", "#234567"), 1L))
                                        .getStatusCode()
                                        .value();
                            });
            var b =
                    executor.submit(
                            () -> {
                                login("ADMIN");
                                barrier.await();
                                return controller
                                        .save(
                                                new InstanceDesignController.DesignPayload(
                                                        Map.of("headerText", "#ffffff"), 1L))
                                        .getStatusCode()
                                        .value();
                            });
          barrier.countDown();assertEquals(Set.of(200,409),Set.of(a.get(10,TimeUnit.SECONDS),b.get(10,TimeUnit.SECONDS)));
        }finally{executor.shutdownNow();}
        var saved=controller.read();assertEquals(2L,saved.revision());
        context.close();
        context = new AnnotationConfigApplicationContext(Config.class);
        new InstanceDesignInitializer(context.getBean(JdbcTemplate.class)).run(null);
        login("ADMIN");
        assertEquals(saved,context.getBean(InstanceDesignController.class).read());
        // Dark twin: stored when set, removed again when cleared, light value untouched.
        var after=context.getBean(InstanceDesignController.class);
        assertEquals(
                200,
                after.save(
                                new InstanceDesignController.DesignPayload(
                                        Map.of("accent", "#2d72d2", "accentDark", "#4c90f0"), 2L))
                        .getStatusCode()
                        .value());
        assertEquals("#4c90f0",after.read().tokens().get("accentDark"));
        assertEquals(
                200,
                after.save(new InstanceDesignController.DesignPayload(Map.of("accentDark", ""), 3L))
                        .getStatusCode()
                        .value());
        assertFalse(after.read().tokens().containsKey("accentDark"));
        assertEquals("#2d72d2", after.read().tokens().get("accent"));
    }
}
