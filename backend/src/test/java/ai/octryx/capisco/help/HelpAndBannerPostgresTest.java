package ai.octryx.capisco.help;

import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.banner.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.repository.TranslationUsageRepository;
import ai.octryx.capisco.i18n.sync.LanguageSyncService;
import ai.octryx.capisco.i18n.sync.TextRegistry;
import ai.octryx.capisco.tenant.TenantContextService;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.util.*;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Opt-in, against a disposable empty PostgreSQL only (never existing data): the schema script
 * first, then Hibernate "update" on top must not need a single extra column; then the services on
 * the real database (row locks, timestamptz, bytea).
 */
@EnabledIfEnvironmentVariable(
        named = "CAPISCO_HELP_BANNER_TEST_URL",
        matches = "jdbc:postgresql://127\\.0\\.0\\.1:15441/helpqa")
class HelpAndBannerPostgresTest {

    static AnnotationConfigApplicationContext context;
    static final String URL = System.getenv("CAPISCO_HELP_BANNER_TEST_URL");

    static DataSource dataSource() {
        return new DriverManagerDataSource(URL, "fixture", "fixture");
    }

    @SuppressWarnings("unchecked")
    static <T> T existing(Class<T> type) {
        return (T) java.lang.reflect.Proxy.newProxyInstance(type.getClassLoader(), new Class[]{type}, (p, m, args) -> {
            if (m.getName().equals("existsById")) return true;
            throw new UnsupportedOperationException(m.getName());
        });
    }

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    @EnableMethodSecurity
    @EnableJpaRepositories(basePackageClasses = {HelpPageRepository.class, PlatformBannerRepository.class, TranslationRepository.class})
    static class Config {
        @Bean DataSource ds() { return dataSource(); }
        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan(
                    "ai.octryx.capisco.help",
                    "ai.octryx.capisco.banner",
                    "ai.octryx.capisco.i18n.model");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "update"));
            return f;
        }
        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory f) { return new JpaTransactionManager(f); }

        @Bean
        AuditTrailService audit() {
            return new AuditTrailService(null, null) {
                @Override
                public void record(String a, String b, String c, String d) {}
            };
        }

        @Bean TenantContextService user() {
            return new TenantContextService(null, null) {
                @Override public String getCurrentUsername() { return SecurityContextHolder.getContext().getAuthentication().getName(); }
            };
        }
        @Bean TextRegistry textRegistry(TranslationRepository t, TranslationUsageRepository u, PlatformTransactionManager tm) {
            return new TextRegistry(t, u, HelpPublicationFixture.TRANSLATOR, new TransactionTemplate(tm), new ObjectMapper());
        }
        @Bean LanguageSyncService languageSync(TranslationRepository t, PlatformTransactionManager tm) {
            return new LanguageSyncService(t, HelpPublicationFixture.TRANSLATOR, new TransactionTemplate(tm));
        }
        @Bean HelpTranslations helpTranslations(TranslationRepository t, TranslationUsageRepository u, TextRegistry r, LanguageSyncService l) {
            return new HelpTranslations(t, u, r, l);
        }
        @Bean HelpService help(HelpPageRepository p, HelpPageContentRepository c, HelpPageAssignmentRepository a, HelpAssetRepository s, HelpTranslations t) {
            return new HelpService(p, c, a, s, HelpPublicationFixture.TARGETS, HelpPublicationFixture.enFr(), t);
        }

        @Bean
        HelpAdminService helpAdmin(
                HelpPageRepository p,
                HelpPageContentRepository c,
                HelpPageAssignmentRepository a,
                HelpAssetRepository s,
                TenantContextService u,
                AuditTrailService au,
                HelpTranslations t) {
            return new HelpAdminService(p, c, a, s, HelpPublicationFixture.TARGETS, HelpPublicationFixture.enFr(), u, au, t);
        }
        @Bean HelpController helpController(HelpService s) { return new HelpController(s); }
        @Bean HelpAdminController helpAdminController(HelpAdminService s) { return new HelpAdminController(s); }

        @Bean
        BannerService banners(
                PlatformBannerRepository b,
                PlatformBannerTextRepository t,
                PlatformBannerDismissalRepository d,
                TenantContextService u,
                AuditTrailService au) {
            return new BannerService(b, t, d, existing(ApplicationRepository.class), new ApplicationAccessService(null) {
                @Override public boolean canSeeApplication(Long id) { return true; }
            }, HelpPublicationFixture.enFr(), u, au);
        }
        @Bean BannerAdminController bannerAdmin(BannerService s) { return new BannerAdminController(s); }
        @Bean BannerController bannerController(BannerService s) { return new BannerController(s); }
    }

    static void login(String user, String role) {
        var token = new TestingAuthenticationToken(user, null, "ROLE_" + role);
        token.setAuthenticated(true);
        SecurityContextHolder.getContext().setAuthentication(token);
    }

    static List<String> columns(JdbcTemplate jdbc) {
        return jdbc.queryForList(
                "SELECT table_name || '.' || column_name FROM information_schema.columns WHERE"
                    + " table_schema = 'public' AND (table_name LIKE 'help_%' OR table_name LIKE"
                    + " 'platform_banner%') ORDER BY 1",
                String.class);
    }

    @BeforeAll
    static void schema() {
        var jdbc = new JdbcTemplate(dataSource());
        // the two menu tables as Hibernate creates them, with a System section
        jdbc.execute(
                "CREATE TABLE IF NOT EXISTS menu_items (id BIGSERIAL PRIMARY KEY, component"
                    + " VARCHAR(255), external BOOLEAN, icon VARCHAR(255), parent_id BIGINT, path"
                    + " VARCHAR(255), position INTEGER NOT NULL, title VARCHAR(255) NOT NULL,"
                    + " translation_key VARCHAR(255), type VARCHAR(255) NOT NULL, visible BOOLEAN,"
                    + " application_id BIGINT, uuid VARCHAR(36) UNIQUE)");
        jdbc.execute(
                "CREATE TABLE IF NOT EXISTS menu_item_roles (menu_item_id BIGINT NOT NULL"
                    + " REFERENCES menu_items(id), role VARCHAR(255))");
        jdbc.update(
                "INSERT INTO menu_items (title, type, position, application_id) SELECT 'System',"
                    + " 'section', 20, 6 WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE title ="
                    + " 'System')");
        var v21 =
                new ResourceDatabasePopulator(new ClassPathResource("schema/help_and_banners.sql"));
        v21.execute(dataSource());
        v21.execute(dataSource()); // idempotent
    }

    @AfterAll
    static void close() {
        if (context != null) context.close();
        SecurityContextHolder.clearContext();
    }

    @Test
    void schemaScriptMatchesEntitiesAndServicesWorkOnPostgres() throws Exception {
        var jdbc = new JdbcTemplate(dataSource());
        assertEquals(
                2,
                jdbc.queryForObject(
                        "SELECT COUNT(*) FROM menu_items WHERE path IN"
                            + " ('/system/banners','/system/help')",
                        Integer.class));
        assertEquals(
                2,
                jdbc.queryForObject(
                        "SELECT COUNT(*) FROM menu_item_roles WHERE role = 'ADMIN'",
                        Integer.class));
        List<String> before = columns(jdbc);

        context = new AnnotationConfigApplicationContext(Config.class);
        assertEquals(
                before,
                columns(jdbc),
                "Hibernate found nothing to add: the script and the entities describe the same"
                    + " tables");

        login("root", "ADMIN");
        var bannerAdmin = context.getBean(BannerAdminController.class);
        var created =
                bannerAdmin
                        .create(
                                new BannerApi.BannerRequest(
                                        BannerKind.WARNING,
                                        true,
                                        null,
                                        null,
                                        true,
                                        null,
                                        List.of("USER"),
                                        "/help",
                                        Map.of(
                                                "en",
                                                new BannerApi.Text("Slow tonight", "Batch runs")),
                                        null))
                        .getBody();
        // two admins save the same revision at the same moment: exactly one wins
        var barrier = new CountDownLatch(1);
        var pool = Executors.newFixedThreadPool(2);
        try {
            Callable<Integer> save =
                    () -> {
                        login("root", "ADMIN");
                        barrier.await();
                        try {
                            bannerAdmin.update(
                                    created.uuid(),
                                    new BannerApi.BannerRequest(
                                            BannerKind.WARNING,
                                            true,
                                            null,
                                            null,
                                            true,
                                            null,
                                            null,
                                            null,
                                            Map.of(
                                                    "en",
                                                    new BannerApi.Text(
                                                            "Edited "
                                                                    + Thread.currentThread()
                                                                            .getName(),
                                                            null)),
                                            0L));
                            return 200;
                        } catch (BannerException e) {
                            return e.getStatus().value();
                        }
                    };
            var a = pool.submit(save);
            var b = pool.submit(save);
            barrier.countDown();
            assertEquals(Set.of(200, 409), Set.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS)));
        } finally {
            pool.shutdownNow();
        }
        login("alice", "USER");
        var bannerUser = context.getBean(BannerController.class);
        assertEquals(1, bannerUser.active("fr", null, null).size());
        bannerUser.dismiss(created.uuid());
        assertEquals(0, bannerUser.active("fr", null, null).size());

        login("root", "ADMIN");
        var helpAdmin = context.getBean(HelpAdminController.class);
        var page =
                helpAdmin
                        .create(
                                new HelpApi.PageRequest(
                                        "pg-start",
                                        true,
                                        List.of(
                                                new HelpApi.Assignment(
                                                        HelpTargetType.APPLICATION, 6L)),
                                        Map.of(
                                                "en",
                                                new HelpApi.ContentInput(
                                                        "Start",
                                                        Map.of("type", "doc", "content", List.of()),
                                                        "<p>Hello <img src=x"
                                                            + " onerror=alert(1)></p>")),
                                        null))
                        .getBody();
        byte[] gif = "GIF89a-tiny".getBytes();
        var image =
                helpAdmin
                        .upload(
                                page.uuid(),
                                new MockMultipartFile("file", "x.gif", "image/gif", gif))
                        .getBody();
        helpAdmin.publish(page.uuid());

        login("alice", "USER");
        var help = context.getBean(HelpController.class);
        var resolved = help.resolve(null, null, 6L, "fr", null).getBody();
        assertEquals("<p>Hello </p>", resolved.html());
        assertTrue(resolved.fallback());
        assertEquals("APPLICATION", resolved.matchedBy());
        assertEquals(
                List.of("pg-start"),
                help.search("hello", "en", null).stream().map(HelpApi.SearchHit::slug).toList());
        assertArrayEquals(gif, help.asset(image.uuid()).getBody());
    }
}
