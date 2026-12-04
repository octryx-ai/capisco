package ai.octryx.capisco.reports.brand;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.reports.ReportTenants;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.AfterEach;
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
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import javax.sql.DataSource;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Report designs: ADMIN maintains them, a design applies to its tenant and every tenant below, and a user reaches
 * only the designs of the tenants they see (downward only). Logos: PNG/SVG, SVG cleaned.
 */
@SpringJUnitConfig(ReportBrandTest.Config.class)
class ReportBrandTest {

    /**
     * The tree: 1 root - 2 tenant A - 3 branch A1; 1 - 4 tenant B. Who is signed in decides what is visible:
     * admin everything, "a1" only 3, "b" only 4, "a" 2 and 3.
     */
    static class Tree extends ReportTenants {
        static final Map<Long, Long> PARENT = Map.of(2L, 1L, 3L, 2L, 4L, 1L);
        static final Map<String, Set<Long>> VISIBLE = Map.of("a", Set.of(2L, 3L), "a1", Set.of(3L), "b", Set.of(4L));
        static final Map<String, Long> OWN = Map.of("a", 2L, "a1", 3L, "b", 4L);
        Tree() { super(null, null); }
        private static String user() { var a = SecurityContextHolder.getContext().getAuthentication(); return a == null ? null : a.getName(); }
        @Override public Optional<Set<Long>> visibleTenantIds() { return "admin".equals(user()) ? Optional.empty() : Optional.of(VISIBLE.get(user())); }
        @Override public Long ownTenantId() { return OWN.get(user()); }
        @Override public String tenantName(Long id) { return id == null ? null : "T" + id; }
        @Override public Long parentOf(Long id) { return id == null ? null : PARENT.get(id); }
        @Override public boolean isAdmin() { return "admin".equals(user()); }
        @Override public boolean exists(Long id) { return id != null && id >= 1 && id <= 4; }
    }

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    @EnableMethodSecurity
    @EnableJpaRepositories(basePackageClasses = ReportBrandProfileRepository.class)
    static class Config {
        @Bean DataSource ds() { return new DriverManagerDataSource("jdbc:h2:mem:report-brand-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", ""); }
        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan("ai.octryx.capisco.reports.brand");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return f;
        }
        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory f) { return new JpaTransactionManager(f); }
        @Bean ReportBrandService brands(ReportBrandProfileRepository p, ReportBrandAssetRepository a) {
            return new ReportBrandService(p, a, new Tree(), new AuditTrailService(null, null) {
                @Override public void record(String action, String type, String id, String details) { }
            });
        }
    }

    @Autowired ReportBrandService brands;
    @Autowired ReportBrandProfileRepository profiles;
    @Autowired ReportBrandAssetRepository assets;

    @AfterEach
    void clean() {
        SecurityContextHolder.clearContext();
        assets.deleteAll();
        profiles.deleteAll();
    }

    static void as(String user) {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(user, "",
                "admin".equals(user) ? List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"))
                        : List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_USER"))));
    }

    static ReportBrandService.Request design(String name, Long tenant, String primary) {
        return new ReportBrandService.Request(name, tenant, Map.of("primary", primary), "ibm-plex-sans", null,
                Map.of("de", "Example AG · vertraulich"), null, 0L);
    }

    static byte[] png(int w, int h) {
        var out = new ByteArrayOutputStream();
        out.writeBytes(new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 'I', 'H', 'D', 'R'});
        out.writeBytes(new byte[]{(byte) (w >>> 24), (byte) (w >>> 16), (byte) (w >>> 8), (byte) w,
                (byte) (h >>> 24), (byte) (h >>> 16), (byte) (h >>> 8), (byte) h, 8, 6, 0, 0, 0});
        return out.toByteArray();
    }

    @Test
    @DisplayName("Only ADMIN maintains designs")
    void adminOnly() {
        as("a");
        assertThrows(AccessDeniedException.class, () -> brands.create(design("A", 2L, "#112233")));
        assertThrows(AccessDeniedException.class, () -> brands.list());
        as("admin");
        assertEquals("A", brands.create(design("A", 2L, "#112233")).get("name"));
        var conflict = assertThrows(ReportBrandService.BrandException.class, () -> brands.create(design("A2", 2L, "#112233")));
        assertEquals("report.brand.tenantTaken", conflict.code());
        var invalid = assertThrows(ReportBrandService.BrandException.class, () -> brands.create(design("X", 4L, "red")));
        assertEquals("report.brand.invalid", invalid.code());
    }

    @Test
    @DisplayName("A design applies to its tenant and below; users reach only the designs of the tenants they see")
    void visibilityDownwardOnly() {
        as("admin");
        brands.create(design("Standard", null, "#000000"));
        String bankA = (String) brands.create(design("Tenant A", 2L, "#aa0000")).get("uuid");
        String logo = (String) ((Map<?, ?>) brands.uploadLogo(bankA, "logo", png(240, 60), "image/png").get("logo")).get("uuid");

        as("a1");
        assertEquals("Tenant A", brands.effective(null).get("name"), "branch A1 inherits the design of tenant A");
        assertEquals("Tenant A", brands.effective(3L).get("name"));
        assertFalse(brands.effective(null).containsKey("tenantId"), "no maintenance fields for readers");
        assertThrows(AccessDeniedException.class, () -> brands.effective(4L), "tenant B is not below A1");
        assertThrows(AccessDeniedException.class, () -> brands.effective(2L), "upward is not visible either");
        assertNotNull(brands.asset(logo), "the logo of the design that applies to A1");

        as("b");
        assertEquals("Standard", brands.effective(null).get("name"));
        assertThrows(ReportBrandService.BrandNotFound.class, () -> brands.asset(logo), "tenant B never sees tenant A's logo");
        Map<String, Object> rendered = brands.forRender(bankA, 4L);
        assertEquals("Standard", rendered.get("name"), "a fixed design of another tenant is not used for B");

        as("a");
        Map<String, Object> forA = brands.forRender("auto", 3L);
        assertEquals("Tenant A", forA.get("name"));
        assertTrue(((String) ((Map<?, ?>) forA.get("logo")).get("dataUri")).startsWith("data:image/png;base64,"));
        assertEquals("#aa0000", ((Map<?, ?>) forA.get("colors")).get("primary"));
        assertEquals("#1d232b", ((Map<?, ?>) forA.get("colors")).get("text"), "missing colours from the default");
    }

    @Test
    @DisplayName("Logos: PNG within 4000 px, SVG cleaned before it is stored; anything else refused")
    void logos() {
        as("admin");
        String uuid = (String) brands.create(design("Standard", null, "#000000")).get("uuid");
        var tooBig = assertThrows(ReportBrandService.BrandException.class, () -> brands.uploadLogo(uuid, "logo", png(5000, 10), "image/png"));
        assertEquals("report.brand.logoInvalid", tooBig.code());
        assertThrows(ReportBrandService.BrandException.class,
                () -> brands.uploadLogo(uuid, "logo", new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0}, "image/jpeg"));
        String svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"200\" height=\"50\" onload=\"alert(1)\">"
                + "<script>alert(2)</script><rect width=\"10\" height=\"10\" fill=\"#123456\"/></svg>";
        var view = brands.uploadLogo(uuid, "logo2", svg.getBytes(StandardCharsets.UTF_8), "image/svg+xml");
        String assetUuid = (String) ((Map<?, ?>) view.get("logo2")).get("uuid");
        String stored = new String(assets.findByUuid(assetUuid).orElseThrow().getBytes(), StandardCharsets.UTF_8);
        assertFalse(stored.contains("script"), stored);
        assertFalse(stored.contains("onload"), stored);
        assertTrue(stored.contains("<rect"), stored);
        assertEquals(200, ((Map<?, ?>) view.get("logo2")).get("width"));
    }

    @Test
    @DisplayName("SVG cleaning: script, events, foreign content, external references and entities never survive")
    void svgSanitizing() {
        String dirty = "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" viewBox=\"0 0 100 40\">"
                + "<style>@import url(https://evil.example/x.css);</style>"
                + "<g onclick=\"steal()\"><path d=\"M0 0L10 10\" fill=\"url(#grad)\" stroke=\"url(https://evil.example/p)\"/></g>"
                + "<foreignObject><iframe src=\"https://evil.example\"/></foreignObject>"
                + "<image href=\"https://evil.example/track.png\"/>"
                + "<use xlink:href=\"https://evil.example/s.svg#a\"/><use href=\"#local\"/>"
                + "<a href=\"javascript:alert(1)\"><text>x</text></a>"
                + "<rect style=\"fill:url(data:image/png;base64,AAAA)\" width=\"1\" height=\"1\"/>"
                + "<!-- comment --><linearGradient id=\"grad\"><stop offset=\"0\" stop-color=\"#fff\"/></linearGradient></svg>";
        String clean = BrandImages.sanitizeSvg(dirty);
        for (String bad : List.of("<style", "@import", "onclick", "foreignObject", "iframe", "<image", "evil.example",
                "javascript", "data:", "comment", "<a ")) {
            assertFalse(clean.contains(bad), bad + " in " + clean);
        }
        assertTrue(clean.contains("url(#grad)"), clean);
        assertTrue(clean.contains("href=\"#local\""), clean);
        assertTrue(clean.contains("<linearGradient") || clean.contains("<lineargradient"), clean);

        assertThrows(BrandImages.Invalid.class, () -> BrandImages.sanitizeSvg(
                "<?xml version=\"1.0\"?><!DOCTYPE svg [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><svg>&x;</svg>"));
        assertThrows(BrandImages.Invalid.class, () -> BrandImages.sanitizeSvg("<html><body>no svg</body></html>"));
        assertThrows(BrandImages.Invalid.class, () -> BrandImages.check(new byte[(int) BrandImages.MAX_SVG_BYTES + 10], "image/svg+xml"));
    }
}
