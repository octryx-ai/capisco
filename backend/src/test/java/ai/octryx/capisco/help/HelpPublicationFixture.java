package ai.octryx.capisco.help;

import ai.octryx.capisco.audit.service.AuditTrailService;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.repository.TranslationUsageRepository;
import ai.octryx.capisco.i18n.sync.LanguageSyncService;
import ai.octryx.capisco.i18n.sync.TextRegistry;
import ai.octryx.capisco.i18n.translate.MachineTranslator;
import ai.octryx.capisco.i18n.translate.TextSegments;
import ai.octryx.capisco.i18n.service.ContentLanguages;
import ai.octryx.capisco.i18n.service.LanguageService;
import ai.octryx.capisco.tenant.TenantContextService;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** Help reading and writing on an in-memory database, with the real method security. */
@SpringJUnitConfig(HelpPublicationFixture.Config.class)
abstract class HelpPublicationFixture {

    static final Instant NOW = Instant.parse("2026-10-23T10:00:00Z");

    /**
     * The world the help explains: applications 6 and 7, App Builder page 101
     * (in app 6) and 102 (in app 7), menu item 201 (in app 6). The test hides
     * targets from the user.
     */
    static class Targets extends HelpTargetAccess {
        final Set<String> hidden = new HashSet<>();
        Targets() { super(null, null, null, null, null); }
        static String key(HelpTargetType t, Long id) { return t + ":" + id; }
        @Override public boolean exists(HelpTargetType t, Long id) {
            return Set.of("APPLICATION:6", "APPLICATION:7", "PAGE:101", "PAGE:102", "MENU_ITEM:201").contains(key(t, id));
        }
        @Override public boolean canSee(HelpTargetType t, Long id) { return exists(t, id) && !hidden.contains(key(t, id)); }
        @Override public Long applicationOf(HelpTargetType t, Long id) {
            if (t == HelpTargetType.APPLICATION) return id;
            return Map.of(101L, 6L, 102L, 7L, 201L, 6L).get(id);
        }
        @Override public HelpApi.Targets targets() {
            return new HelpApi.Targets(List.of(new HelpApi.ApplicationTarget(6L, "Orders")), List.of(), List.of());
        }
    }

    static class TestClock extends Clock {
        volatile Instant now = NOW;
        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    /**
     * The translator at the existing seam: upper case, markers kept. Off unless a test switches it on, so a
     * publish does not start background work that outlives its test.
     */
    static class FakeTranslator implements MachineTranslator {
        volatile boolean on;
        final List<String> seen = new java.util.concurrent.CopyOnWriteArrayList<>();
        @Override public boolean available() { return on; }
        @Override public String model() { return "fake"; }
        @Override public List<String> translate(List<String> texts, String from, String to, Kind kind) {
            seen.addAll(texts);
            return texts.stream().map(t -> TextSegments.join(TextSegments.split(t).stream().map(p -> p.toUpperCase()).toList())).toList();
        }
    }

    /** Deliberately not a Spring bean: so no proxy sits in front and the test can set its fields. */
    static final Targets TARGETS = new Targets();
    static final FakeTranslator TRANSLATOR = new FakeTranslator();
    static final TestClock CLOCK = new TestClock();

    static ContentLanguages enFr() {
        Language en = new Language("en", "English", true);
        en.setDefaultLanguage(true);
        Language fr = new Language("fr", "Français", true);
        return new ContentLanguages(new LanguageService(null) {
            @Override public List<Language> getActiveLanguages() { return List.of(en, fr); }
            @Override public Optional<Language> getDefaultLanguage() { return Optional.of(en); }
        });
    }

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    @EnableMethodSecurity
    @EnableJpaRepositories(basePackageClasses = {HelpPageRepository.class, TranslationRepository.class})
    static class Config {
        @Bean DataSource ds() { return new DriverManagerDataSource("jdbc:h2:mem:help-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", ""); }
        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan("ai.octryx.capisco.help", "ai.octryx.capisco.i18n.model");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return f;
        }
        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory f) { return new JpaTransactionManager(f); }
        @Bean TextRegistry textRegistry(TranslationRepository t, TranslationUsageRepository u, PlatformTransactionManager tm) {
            return new TextRegistry(t, u, TRANSLATOR, new TransactionTemplate(tm), new ObjectMapper());
        }
        @Bean LanguageSyncService languageSync(TranslationRepository t, PlatformTransactionManager tm) {
            return new LanguageSyncService(t, TRANSLATOR, new TransactionTemplate(tm));
        }
        @Bean HelpTranslations helpTranslations(TranslationRepository t, TranslationUsageRepository u, TextRegistry r, LanguageSyncService l) {
            return new HelpTranslations(t, u, r, l);
        }
        @Bean HelpService helpService(HelpPageRepository p, HelpPageContentRepository c, HelpPageAssignmentRepository a, HelpAssetRepository s,
                                      HelpTranslations t) {
            return new HelpService(p, c, a, s, TARGETS, enFr(), t);
        }
        @Bean HelpAdminService helpAdminService(HelpPageRepository p, HelpPageContentRepository c, HelpPageAssignmentRepository a, HelpAssetRepository s,
                                                HelpTranslations t) {
            AuditTrailService audit = new AuditTrailService(null, null) { @Override public void record(String x, String y, String z, String d) {} };
            TenantContextService user = new TenantContextService(null, null) {
                @Override public String getCurrentUsername() { return SecurityContextHolder.getContext().getAuthentication().getName(); }
            };
            return new HelpAdminService(p, c, a, s, TARGETS, enFr(), user, audit, t, CLOCK);
        }
        @Bean HelpController helpController(HelpService s) { return new HelpController(s); }
        @Bean HelpAdminController helpAdminController(HelpAdminService s) { return new HelpAdminController(s); }
    }

    @Autowired HelpController help;
    @Autowired HelpAdminController admin;
    @Autowired HelpPageRepository pages;
    @Autowired HelpPageContentRepository contents;
    @Autowired HelpPageAssignmentRepository assignments;
    @Autowired HelpAssetRepository assets;
    @Autowired TranslationRepository translations;
    @Autowired TranslationUsageRepository usages;

    static void login(String user, String... roles) {
        String[] authorities = new String[roles.length];
        for (int i = 0; i < roles.length; i++) authorities[i] = "ROLE_" + roles[i];
        var token = new TestingAuthenticationToken(user, null, authorities);
        token.setAuthenticated(true);
        SecurityContextHolder.getContext().setAuthentication(token);
    }

    @BeforeEach void reset() {
        TRANSLATOR.on = false;
        TRANSLATOR.seen.clear();
        usages.deleteAll();
        translations.deleteAll();
        assets.deleteAll();
        assignments.deleteAll();
        contents.deleteAll();
        pages.deleteAll();
        TARGETS.hidden.clear();
        CLOCK.now = NOW;
        login("root", "ADMIN");
    }

    @AfterEach void logout() { SecurityContextHolder.clearContext(); }

    static HelpApi.ContentInput text(String title, String html) {
        return new HelpApi.ContentInput(title, Map.of("type", "doc"), html);
    }

    static HelpApi.PageRequest page(String slug, boolean isDefault, List<HelpApi.Assignment> targets, Long revision, Object... langTitleHtml) {
        Map<String, HelpApi.ContentInput> c = new LinkedHashMap<>();
        for (int i = 0; i < langTitleHtml.length; i += 3) c.put((String) langTitleHtml[i], text((String) langTitleHtml[i + 1], (String) langTitleHtml[i + 2]));
        return new HelpApi.PageRequest(slug, isDefault, targets, c, revision);
    }

    static HelpApi.Assignment on(HelpTargetType type, long id) { return new HelpApi.Assignment(type, id); }

    /** Creates and publishes; returns the uuid. */
    String published(String slug, boolean isDefault, List<HelpApi.Assignment> targets, Object... langTitleHtml) {
        String uuid = admin.create(page(slug, isDefault, targets, null, langTitleHtml)).getBody().uuid();
        admin.publish(uuid);
        return uuid;
    }

    String resolvedSlug(Long pageId, Long menuItemId, Long applicationId) {
        var answer = help.resolve(pageId, menuItemId, applicationId, "en", null);
        return answer.getStatusCode().value() == 204 ? null : answer.getBody().slug();
    }
}
