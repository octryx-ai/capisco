package ai.octryx.capisco.reports;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.reports.brand.ReportBrandService;
import ai.octryx.capisco.reports.render.PdfRenderer;
import ai.octryx.capisco.reports.render.ReportRender;
import ai.octryx.capisco.reports.render.ReportRenderAuthentication;
import ai.octryx.capisco.reports.render.ReportRenderRepository;
import ai.octryx.capisco.reports.render.ReportRenderTickets;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.AfterEach;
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
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import javax.sql.DataSource;
import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.*;

/**
 * POST /api/reports/{pageId}/pdf with a stub renderer that behaves like the print view: it uses the ticket, reads the
 * render context, reports its status and returns a PDF.
 */
@SpringJUnitConfig(ReportPdfTest.Config.class)
class ReportPdfTest {

    static final String LAYOUT =
            """
{"containers":[{"id":"c1","components":[{"id":"h1","type":"heading","properties":{"text":"Order overview"}}]}],
 "queries":[{"name":"q","kind":"sql","datasetId":45,"sql":"select count(*) as n from t where tenant_id = ${report.tenant}"}],
 "settings":{"pageType":"report","report":{"version":1,"title":"Monthly Sales",
   "parameters":[{"name":"tenant","type":"tenant","default":"user"},
                 {"name":"period","type":"period","default":"previousMonth","required":true}]}}}""";

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    @EnableJpaRepositories(basePackageClasses = ReportRenderRepository.class)
    static class Config {
        @Bean DataSource ds() {
            return new DriverManagerDataSource(
                    "jdbc:h2:mem:report-pdf-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
        }
        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan("ai.octryx.capisco.reports.render");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return f;
        }
        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory f) { return new JpaTransactionManager(f); }
        @Bean ReportRenderTickets tickets(ReportRenderRepository repo) {
            return new ReportRenderTickets(
                    repo,
                    "dGVzdC1zZWNyZXQtdGVzdC1zZWNyZXQtdGVzdC1zZWNyZXQtdGVzdC1zZWNyZXQtdGVzdC1zZWNyZXQ=",
                    Duration.ofSeconds(60),
                    Duration.ofSeconds(120));
        }
    }

    /** Page 812 (published report), 813 (report without published version), 814 (ordinary page); 900 invisible. */
    static class Pages extends ReportPages {
        Pages() { super(null, null, null); }
        @Override public Optional<Page> page(Long id) {
            if (id == 812)
                return Optional.of(
                        new Page(
                                812L,
                                "Monthly report",
                                null,
                                "reports",
                                null,
                                "admin",
                                2000,
                                null,
                                null,
                                null,
                                null));
            if (id == 813)
                return Optional.of(
                        new Page(
                                813L, "Entwurf", null, "reports", null, "admin", null, 3, null,
                                null, null));
            if (id == 814)
                return Optional.of(
                        new Page(
                                814L, "App", null, "1", null, "admin", 1000, null, null, null,
                                null));
            if (id == 900)
                return Optional.of(
                        new Page(
                                900L, "Secret", null, "reports", null, "admin", 1000, null, null,
                                null, null));
            return Optional.empty();
        }
        @Override public void require(Long pageId, Permission permission) {
            if (pageId == 900) throw new AccessDeniedException("No VIEW");
        }
        @Override public String layout(Long pageId, Integer version) {
            if (version == null) return null;
            return pageId == 814 ? "{\"containers\":[]}" : LAYOUT;
        }
        @Override public JsonNode publishedLayout(Page page) { return ReportLayout.parse(layout(page.id(), page.activeVersion())); }
        @Override public boolean onThisStage(Page page) { return true; }
        volatile boolean editor = true;
        @Override public List<Page> viewable() { return List.of(page(812L).orElseThrow(), page(813L).orElseThrow()); }
        @Override public boolean can(Long pageId, Permission permission) { return permission == Permission.VIEW || editor; }
        @Override public String workingLayout(Page page) { return LAYOUT; }
    }

    static class Tenants extends ReportTenants {
        Tenants() { super(null, null); }
        @Override public Optional<Set<Long>> visibleTenantIds() { return Optional.of(Set.of(7L, 8L)); }
        @Override public Long ownTenantId() { return 7L; }
        @Override public String tenantName(Long id) { return "Example Co"; }
    }

    static class Brands extends ReportBrandService {
        Brands() { super(null, null, null, null); }
        @Override public Map<String, Object> forRender(String fixed, Long tenant) {
            return Map.of("name", "Example Co", "tenant", tenant);
        }
    }

    /** The print view, simulated: what it does decides the outcome. */
    static class StubRenderer implements PdfRenderer {
        volatile Function<String, String> printView = t -> "ready";
        volatile boolean available = true;
        volatile ReportService service;
        volatile ReportRenderTickets tickets;
        final List<Map<String, Object>> contexts = new CopyOnWriteArrayList<>();
        final List<Job> jobs = new CopyOnWriteArrayList<>();

        @Override public boolean available() { return available; }

        @Override public long render(Job job, OutputStream out) throws RenderException {
            jobs.add(job);
            String ticket =
                    URLDecoder.decode(
                            job.url().substring(job.url().indexOf("rt=") + 3),
                            StandardCharsets.UTF_8);
            String state = printView.apply(ticket);
            if (state.equals("never-opened")) {
                write(out, "%PDF-1.4 error page");
                return 19;
            }
            ReportRender render = tickets.redeem(ticket);
            var auth = new ReportRenderAuthentication(tickets.find(render.getId()).orElseThrow(), ReportRenderAuthentication.Phase.SESSION);
            contexts.add(service.renderContext(auth));
            if (state.equals("error")) {
                service.status(auth, "error", "Query q failed (403)", null);
                write(out, "%PDF-1.4 error page");
                return 19;
            }
            if (state.equals("timeout"))
                throw new RenderException(RenderException.Kind.TIMEOUT, "slow");
            service.status(auth, "ready", null, 3);
            String pdf =
                    "%PDF-1.7\n"
                        + "1 0 obj\n"
                        + "<</Type /Catalog /Pages 2 0 R>>\n"
                        + "endobj\n"
                        + "2 0 obj\n"
                        + "<</Type /Pages\n"
                        + "/Count 3\n"
                        + "/Kids [3 0 R 4 0 R 5 0 R]>>\n"
                        + "endobj\n"
                        + "%%EOF\n";
            write(out, pdf);
            return pdf.length();
        }

        private static void write(OutputStream out, String s) {
            try { out.write(s.getBytes(StandardCharsets.ISO_8859_1)); } catch (java.io.IOException e) { throw new IllegalStateException(e); }
        }
    }

    @Autowired ReportRenderTickets tickets;
    @Autowired ReportRenderRepository renders;

    final StubRenderer renderer = new StubRenderer();
    final List<String> audit = new CopyOnWriteArrayList<>();
    ReportService service;
    ReportController controller;

    @Test
    @DisplayName(
            "The list: editors see drafts, a reader (every tenant user) only published reports,"
                + " without draft versions")
    void listForReadersHasPublishedReportsOnly() {
        var pages = new Pages();
        var svc =
                new ReportService(
                        pages,
                        new Tenants(),
                        new Brands(),
                        tickets,
                        renderer,
                        new AuditTrailService(null, null) {
                            @Override
                            public void record(
                                    String action, String type, String id, String details) {}
                        },
                        Clock.fixed(Instant.parse("2026-11-05T09:00:00Z"), ZoneOffset.UTC),
                        "http://app.example.internal:8080/base",
                        Duration.ofSeconds(90),
                        1_000_000,
                        2);
        assertEquals(List.of(812L, 813L), svc.list().stream().map(m -> m.get("id")).toList());
        assertEquals(true, svc.list().get(0).get("canEdit"));
        pages.editor = false;
        var reader = svc.list();
        assertEquals(List.of(812L), reader.stream().map(m -> m.get("id")).toList());
        assertNull(reader.get(0).get("draftVersion"));
        assertEquals(false, reader.get(0).get("canEdit"));
    }

    @BeforeEach
    void setUp() {
        service =
                new ReportService(
                        new Pages(),
                        new Tenants(),
                        new Brands(),
                        tickets,
                        renderer,
                        new AuditTrailService(null, null) {
                            @Override
                            public void record(
                                    String action, String type, String id, String details) {
                                audit.add(action + " " + type + " " + id + " " + details);
                            }
                        },
                        Clock.fixed(Instant.parse("2026-11-05T09:00:00Z"), ZoneOffset.UTC),
                        "http://app.example.internal:8080/base",
                        Duration.ofSeconds(90),
                        1_000_000,
                        2);
        renderer.service = service;
        renderer.tickets = tickets;
        controller = new ReportController(service, null, new Pages());
        SecurityContextHolder.getContext()
                .setAuthentication(new TestingAuthenticationToken("anna", "", "ROLE_USER"));
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName(
            "The PDF: streamed with page count and checksum; the print view saw the bound"
                + " parameters; audited")
    void pdf() throws Exception {
        var response =
                controller.pdf(
                        812L,
                        new ReportController.ParamsRequest(
                                Map.of("period", "previousMonth"), "de", null));
        assertEquals(200, response.getStatusCode().value());
        assertEquals("application/pdf", response.getHeaders().getContentType().toString());
        assertEquals("3", response.getHeaders().getFirst("X-Report-Pages"));
        assertEquals("2.0", response.getHeaders().getFirst("X-Report-Version"));
        assertTrue(
                response.getHeaders()
                        .getContentDisposition()
                        .getFilename()
                        .startsWith("monthly-sales-2026-10-01"));
        var body = new ByteArrayOutputStream();
        response.getBody().writeTo(body);
        assertTrue(body.toString(StandardCharsets.ISO_8859_1).startsWith("%PDF-1.7"));

        var job = renderer.jobs.get(0);
        assertTrue(
                job.url()
                        .startsWith(
                                "http://app.example.internal:8080/base/reports/812/print?rt=rt1."),
                job.url());
        Map<String, Object> context = renderer.contexts.get(0);
        assertEquals(
                Map.of(
                        "report.tenant",
                        7,
                        "report.period",
                        "between 2026-10-01 and 2026-11-01",
                        "report.period.from",
                        "2026-10-01",
                        "report.period.to",
                        "2026-11-01"),
                context.get("values"));
        assertEquals(
                "Oktober 2026",
                ((Map<?, ?>) ((Map<?, ?>) context.get("parameters")).get("period")).get("label"));
        assertEquals(7L, ((Map<?, ?>) context.get("brand")).get("tenant"));

        ReportRender row = renders.findById(renderer.jobs.get(0).traceId()).orElseThrow();
        assertEquals("anna", row.getUsername());
        assertEquals("ROLE_USER", row.getAuthorities());
        assertNotNull(row.getFinishedAt(), "the session ends with the PDF");
        assertTrue(
                audit.get(0)
                        .startsWith(
                                "EXPORT REPORT_PDF 812 PDF of report 'Monthly Sales' version 2.0,"
                                    + " tenant 7, period 2026-10-01..2026-11-01"),
                audit.get(0));
        assertTrue(audit.get(0).contains("3 pages"), audit.get(0));
    }

    @Test
    @DisplayName(
            "Errors: the print view's own error (422), a view that never opened (422), timeout"
                + " (504), not configured (503)")
    void failures() {
        renderer.printView = t -> "error";
        var e = assertThrows(ReportException.class, () -> service.pdf(812L, Map.of(), "de"));
        assertEquals(422, e.status().value());
        assertEquals("Query q failed (403)", e.getMessage());

        renderer.printView = t -> "never-opened";
        assertEquals(
                422,
                assertThrows(ReportException.class, () -> service.pdf(812L, Map.of(), "de"))
                        .status()
                        .value());

        renderer.printView = t -> "timeout";
        assertEquals(
                "report.render.timeout",
                assertThrows(ReportException.class, () -> service.pdf(812L, Map.of(), "de"))
                        .code());
        assertTrue(audit.stream().allMatch(a -> a.startsWith("EXPORT_FAILED")), audit.toString());

        renderer.available = false;
        assertEquals(
                503,
                assertThrows(ReportException.class, () -> service.pdf(812L, Map.of(), "de"))
                        .status()
                        .value());
    }

    @Test
    @DisplayName(
            "Refused before rendering: foreign tenant (403), bad parameters (400), unpublished"
                + " (404), no report, no VIEW")
    void refusedEarly() {
        long before = renders.count();
        assertThrows(
                AccessDeniedException.class, () -> service.pdf(812L, Map.of("tenant", 99), "de"));
        var bad =
                assertThrows(
                        ReportException.class,
                        () -> service.pdf(812L, Map.of("period", "lastCentury", "x", 1), "de"));
        assertEquals("report.params.invalid", bad.code());
        assertEquals(2, ((List<?>) bad.extra().get("problems")).size());
        assertEquals(
                "report.notPublished",
                assertThrows(ReportException.class, () -> service.pdf(813L, Map.of(), "de"))
                        .code());
        assertEquals(
                "report.notFound",
                assertThrows(ReportException.class, () -> service.pdf(814L, Map.of(), "de"))
                        .code());
        assertThrows(AccessDeniedException.class, () -> service.pdf(900L, Map.of(), "de"));
        assertTrue(renderer.jobs.isEmpty(), "nothing reached the renderer");
        assertEquals(before, renders.count(), "no ticket was issued");
    }

    @Test
    @DisplayName("Page count from the PDF page tree")
    void pageCount() throws Exception {
        var file = Files.createTempFile("count", ".pdf");
        Files.writeString(
                file,
                "<</Type /Pages /Kids [1 0 R] /Count 12>> <</Type /Page /Parent 2 0 R>>",
                StandardCharsets.ISO_8859_1);
        assertEquals(12, ReportFormat.countPages(file));
        Files.delete(file);
    }
}
