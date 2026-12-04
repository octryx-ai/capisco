package ai.octryx.capisco.banner;

import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.service.ContentLanguages;
import ai.octryx.capisco.i18n.service.LanguageService;
import ai.octryx.capisco.tenant.TenantContextService;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import javax.sql.DataSource;
import java.lang.reflect.Method;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** Banner service and controllers on an in-memory database, with the real method security. */
@SpringJUnitConfig(BannerServiceTest.Config.class)
class BannerServiceTest {

    static final Instant NOW = Instant.parse("2026-10-23T10:00:00Z");

    /** A clock the test can move. */
    static class TestClock extends Clock {
        volatile Instant now = NOW;
        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    /** Applications 6 and 7 exist; the test decides which ones the user may not see. */
    static class Apps extends ApplicationAccessService {
        // a Spring proxy sits in front of this bean: always go through methods, never the field
        private final Set<Long> hidden = new HashSet<>();
        Apps() { super(null); }
        public void hide(Long id) { hidden.add(id); }
        public void showAll() { hidden.clear(); }
        @Override public boolean canSeeApplication(Long id) { return id == null || !hidden.contains(id); }
    }

    static class User extends TenantContextService {
        User() { super(null, null); }
        @Override public String getCurrentUsername() { return SecurityContextHolder.getContext().getAuthentication().getName(); }
    }

    @SuppressWarnings("unchecked")
    static <T> T applicationsExisting(Class<T> type, Set<Long> ids) {
        return (T) java.lang.reflect.Proxy.newProxyInstance(type.getClassLoader(), new Class[]{type}, (p, m, args) -> {
            if (m.getName().equals("existsById")) return ids.contains(args[0]);
            throw new UnsupportedOperationException(m.getName());
        });
    }

    static ContentLanguages enFr() {
        Language en = new Language("en", "English", true);
        en.setDefaultLanguage(true);
        Language fr = new Language("fr", "Fran\u00e7ais", true);
        return new ContentLanguages(new LanguageService(null) {
            @Override public List<Language> getActiveLanguages() { return List.of(en, fr); }
            @Override public Optional<Language> getDefaultLanguage() { return Optional.of(en); }
        });
    }

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    @EnableMethodSecurity
    @EnableJpaRepositories(basePackageClasses = PlatformBannerRepository.class)
    static class Config {
        @Bean DataSource ds() {
            return new DriverManagerDataSource(
                    "jdbc:h2:mem:banner-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
        }
        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan("ai.octryx.capisco.banner");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return f;
        }
        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory f) { return new JpaTransactionManager(f); }
        @Bean TestClock clock() { return new TestClock(); }
        @Bean Apps apps() { return new Apps(); }

        @Bean
        BannerService service(
                PlatformBannerRepository b,
                PlatformBannerTextRepository t,
                PlatformBannerDismissalRepository d,
                Apps apps,
                TestClock clock) {
            AuditTrailService audit = new AuditTrailService(null, null) { @Override public void record(String a, String e, String id, String details) {} };
            return new BannerService(b, t, d, applicationsExisting(ApplicationRepository.class, Set.of(6L, 7L)), apps, enFr(), new User(), audit, clock);
        }
        @Bean BannerController controller(BannerService s) { return new BannerController(s); }
        @Bean BannerAdminController adminController(BannerService s) { return new BannerAdminController(s); }
    }

    @Autowired BannerController banners;
    @Autowired BannerAdminController admin;
    @Autowired PlatformBannerRepository repository;
    @Autowired PlatformBannerTextRepository texts;
    @Autowired PlatformBannerDismissalRepository dismissals;
    @Autowired TestClock clock;
    @Autowired Apps apps;

    static void login(String user, String... roles) {
        String[] authorities = new String[roles.length];
        for (int i = 0; i < roles.length; i++) authorities[i] = "ROLE_" + roles[i];
        var token = new TestingAuthenticationToken(user, null, authorities);
        token.setAuthenticated(true);
        SecurityContextHolder.getContext().setAuthentication(token);
    }

    @BeforeEach void reset() {
        dismissals.deleteAll();
        texts.deleteAll();
        repository.deleteAll();
        clock.now = NOW;
        apps.showAll();
        login("root", "ADMIN");
    }

    @AfterEach void logout() { SecurityContextHolder.clearContext(); }

    static BannerApi.BannerRequest info(String en, String fr) {
        Map<String, BannerApi.Text> t =
                fr == null
                        ? Map.of("en", new BannerApi.Text(en, "msg " + en))
                        : Map.of(
                                "en",
                                new BannerApi.Text(en, "msg " + en),
                                "fr",
                                new BannerApi.Text(fr, "Message " + fr));
        return new BannerApi.BannerRequest(BannerKind.INFO, true, null, null, true, null, null, null, t, null);
    }

    static BannerApi.BannerRequest with(BannerApi.BannerRequest r, BannerKind kind, Long applicationId, List<String> roles, Long revision) {
        return new BannerApi.BannerRequest(
                kind,
                r.dismissible(),
                r.startsAt(),
                r.endsAt(),
                r.enabled(),
                applicationId,
                roles,
                r.linkUrl(),
                r.texts(),
                revision);
    }

    @Test
    void userSeesTheRightBannersInTheRightLanguageAndOrder() {
        admin.create(info("Info old", "Info ancienne"));
        clock.now = NOW.plusSeconds(10);
        admin.create(info("Info new", null));
        admin.create(
                with(
                        info("Down tonight", "En panne ce soir"),
                        BannerKind.MAINTENANCE,
                        null,
                        null,
                        null));
        admin.create(with(info("Orders app only", null), BannerKind.WARNING, 6L, null, null));
        admin.create(
                with(info("Analysts only", null), BannerKind.INFO, null, List.of("ANALYST"), null));
        var later = new BannerApi.BannerRequest(BannerKind.INFO, true, NOW.plusSeconds(3600), null, true, null, null, null,
                Map.of("en", new BannerApi.Text("Later", null)), null);
        admin.create(later);

        login("alice", "USER");
        var startPage = banners.active("fr", null, null);
        assertEquals(
                List.of("En panne ce soir", "Info new", "Info ancienne"),
                startPage.stream().map(BannerApi.ActiveBanner::title).toList());
        assertFalse(startPage.get(0).dismissible(), "maintenance cannot be closed");
        assertFalse(startPage.get(0).fallback());
        assertTrue(startPage.get(1).fallback(), "no French text: English with fallback");

        var inOrdersApp = banners.active(null, 6L, "fr-CA,fr;q=0.9");
        assertEquals(
                List.of("En panne ce soir", "Orders app only", "Info new", "Info ancienne"),
                inOrdersApp.stream().map(BannerApi.ActiveBanner::title).toList());

        apps.hide(6L);
        assertEquals(
                3,
                banners.active("en", 6L, null).size(),
                "an app the user may not see shows none of its banners");

        login("bob", "ANALYST");
        assertTrue(
                banners.active("en", null, null).stream()
                        .anyMatch(b -> b.title().equals("Analysts only")));

        clock.now = NOW.plusSeconds(7200);
        assertTrue(
                banners.active("en", null, null).stream().anyMatch(b -> b.title().equals("Later")),
                "the scheduled one starts on time");
    }

    @Test
    void dismissingHidesForThatUserOnlyAndSurvivesEditsUntilReset() {
        var created = admin.create(info("Hello", null)).getBody();
        var maintenance =
                admin.create(with(info("Down", null), BannerKind.MAINTENANCE, null, null, null))
                        .getBody();
        assertFalse(
                maintenance.dismissible(), "maintenance stored as not dismissible even when asked");

        login("alice", "USER");
        assertEquals(204, banners.dismiss(created.uuid()).getStatusCode().value());
        assertEquals(
                204,
                banners.dismiss(created.uuid()).getStatusCode().value(),
                "closing twice is fine");
        var e = assertThrows(BannerException.class, () -> banners.dismiss(maintenance.uuid()));
        assertEquals(409, e.getStatus().value());
        assertEquals(
                List.of("Down"),
                banners.active("en", null, null).stream()
                        .map(BannerApi.ActiveBanner::title)
                        .toList());

        login("bob", "USER");
        assertEquals(2, banners.active("en", null, null).size());

        login("root", "ADMIN");
        admin.update(
                created.uuid(),
                with(info("Hello again", null), BannerKind.INFO, null, null, created.revision()));
        login("alice", "USER");
        assertEquals(1, banners.active("en", null, null).size(), "an edit does not bring it back");

        login("root", "ADMIN");
        assertEquals(1, admin.get(created.uuid()).dismissalCount());
        admin.resetDismissals(created.uuid());
        login("alice", "USER");
        assertEquals(2, banners.active("en", null, null).size(), "show again");
    }

    @Test
    void staleRevisionIsAConflict() {
        var created = admin.create(info("v0", null)).getBody();
        assertEquals(0, created.revision());
        var saved =
                admin.update(
                        created.uuid(), with(info("v1", null), BannerKind.INFO, null, null, 0L));
        assertEquals(1, saved.revision());
        var e =
                assertThrows(
                        BannerException.class,
                        () ->
                                admin.update(
                                        created.uuid(),
                                        with(info("v1b", null), BannerKind.INFO, null, null, 0L)));
        assertEquals(409, e.getStatus().value());
        assertEquals("REVISION_CONFLICT", e.getCode());
        assertEquals(1L, e.body().get("revision"));
        assertEquals("v1", admin.get(created.uuid()).texts().get("en").title());
    }

    @Test
    void validationErrorsAreBadRequests() {
        var noDefault = new BannerApi.BannerRequest(BannerKind.INFO, true, null, null, true, null, null, null,
                Map.of("fr", new BannerApi.Text("Seulement en fran\u00e7ais", null)), null);
        assertEquals(400, assertThrows(BannerException.class, () -> admin.create(noDefault)).getStatus().value());
        var unknownLanguage =
                new BannerApi.BannerRequest(
                        BannerKind.INFO,
                        true,
                        null,
                        null,
                        true,
                        null,
                        null,
                        null,
                        Map.of(
                                "en",
                                new BannerApi.Text("x", null),
                                "it",
                                new BannerApi.Text("y", null)),
                        null);
        assertEquals(400, assertThrows(BannerException.class, () -> admin.create(unknownLanguage)).getStatus().value());
        assertEquals(
                400,
                assertThrows(
                                BannerException.class,
                                () ->
                                        admin.create(
                                                with(
                                                        info("x", null),
                                                        BannerKind.INFO,
                                                        99L,
                                                        null,
                                                        null)))
                        .getStatus()
                        .value());
        assertEquals(0, repository.count());
    }

    @Test
    void onlyAdminsMaintainBanners() {
        var created = admin.create(info("x", null)).getBody();
        login("alice", "USER");
        assertThrows(AccessDeniedException.class, () -> admin.list());
        assertThrows(AccessDeniedException.class, () -> admin.create(info("y", null)));
        assertThrows(
                AccessDeniedException.class, () -> admin.update(created.uuid(), info("y", null)));
        assertThrows(AccessDeniedException.class, () -> admin.delete(created.uuid()));
        assertThrows(AccessDeniedException.class, () -> admin.resetDismissals(created.uuid()));
        assertEquals(1, banners.active("en", null, null).size());

        for (Method m : BannerAdminController.class.getDeclaredMethods()) {
            if (m.isAnnotationPresent(org.springframework.web.bind.annotation.ExceptionHandler.class) || m.isSynthetic()) continue;
            assertEquals(
                    "hasRole('ADMIN')", m.getAnnotation(PreAuthorize.class).value(), m.getName());
        }
        assertEquals(
                "isAuthenticated()",
                BannerController.class.getAnnotation(PreAuthorize.class).value());

        login("root", "ADMIN");
        assertEquals(204, admin.delete(created.uuid()).getStatusCode().value());
        assertEquals(0, texts.count());
    }
}
