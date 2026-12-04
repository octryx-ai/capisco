package ai.octryx.capisco.reports.render;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Render tickets: bound to their claims, single use, short-lived; the render session admits only the print view's
 * calls of its own page and fixes the report.* values.
 */
@SpringJUnitConfig(ReportRenderTicketTest.Config.class)
class ReportRenderTicketTest {

    static final Instant NOW = Instant.parse("2026-11-05T10:00:00Z");
    static final MovableClock CLOCK = new MovableClock();

    static class MovableClock extends Clock {
        volatile Instant now = NOW;
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    @EnableJpaRepositories(basePackageClasses = ReportRenderRepository.class)
    static class Config {
        @Bean DataSource ds() {
            return new DriverManagerDataSource(
                    "jdbc:h2:mem:report-render-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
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
                    ReportRenderTickets.deriveKey(
                            "dGVzdC1zZWNyZXQtdGVzdC1zZWNyZXQtdGVzdC1zZWNyZXQtdGVzdC1zZWNyZXQtdGVzdC1zZWNyZXQ="),
                    CLOCK,
                    Duration.ofSeconds(60),
                    Duration.ofSeconds(120));
        }
    }

    @Autowired ReportRenderTickets tickets;
    @Autowired ReportRenderRepository renders;

    @BeforeEach
    void reset() {
        CLOCK.now = NOW;
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    private ReportRenderTickets.Issued issue(long pageId) {
        String params =
                "{\"parameters\":{\"tenant\":{\"id\":7}},\"values\":{\"report.tenant\":7,\"report.period\":\"between"
                    + " 2026-10-01 and 2026-11-01\"}}";
        return tickets.issue(
                "anna", List.of("ROLE_USER"), pageId, 2000, params, "ab".repeat(32), 7L, "de");
    }

    @Test
    @DisplayName("A ticket is used once: the second use, from any instance, is refused")
    void singleUse() {
        var t = issue(812);
        ReportRender r = tickets.redeem(t.ticket());
        assertEquals("anna", r.getUsername());
        assertNotNull(r.getTicketUsedAt());
        assertThrows(ReportRenderTickets.InvalidTicket.class, () -> tickets.redeem(t.ticket()));
    }

    @Test
    @DisplayName("A ticket expires after 60 s; a session after 120 s and when the PDF is done")
    void expiry() {
        var late = issue(812);
        CLOCK.now = NOW.plusSeconds(61);
        assertThrows(ReportRenderTickets.InvalidTicket.class, () -> tickets.redeem(late.ticket()));

        CLOCK.now = NOW;
        var t = issue(812);
        String session = tickets.sessionToken(tickets.redeem(t.ticket()));
        assertEquals(t.id(), tickets.session(session).getId());
        CLOCK.now = NOW.plusSeconds(121);
        assertThrows(ReportRenderTickets.InvalidTicket.class, () -> tickets.session(session));

        CLOCK.now = NOW;
        var t2 = issue(812);
        String session2 = tickets.sessionToken(tickets.redeem(t2.ticket()));
        tickets.finish(t2.id());
        assertThrows(
                ReportRenderTickets.InvalidTicket.class,
                () -> tickets.session(session2),
                "ended with the PDF");
    }

    @Test
    @DisplayName(
            "The signature covers the claims: a changed row, a forged signature or a ticket used as"
                + " session fail")
    void boundToClaims() {
        var t = issue(812);
        String[] parts = t.ticket().split("\\.");
        assertThrows(
                ReportRenderTickets.InvalidTicket.class,
                () -> tickets.redeem(parts[0] + "." + parts[1] + ".AAAA"));
        assertThrows(
                ReportRenderTickets.InvalidTicket.class,
                () -> tickets.session("rs1." + parts[1] + "." + parts[2]),
                "a ticket's signature is no session token");
        // someone widens the stored rights: the ticket no longer verifies
        ReportRender row = renders.findById(t.id()).orElseThrow();
        row.setAuthorities("ROLE_USER,ROLE_ADMIN");
        renders.saveAndFlush(row);
        assertThrows(ReportRenderTickets.InvalidTicket.class, () -> tickets.redeem(t.ticket()));
        assertNull(
                renders.findById(t.id()).orElseThrow().getTicketUsedAt(),
                "a refused ticket is not used up");
    }

    // ------------------------------------------------------------------ the filter

    private MockHttpServletResponse call(MockHttpServletRequest request, AtomicReference<Object> seen) throws Exception {
        return call(request, seen, 0);
    }

    private MockHttpServletResponse call(MockHttpServletRequest request, AtomicReference<Object> seen, int renderPort) throws Exception {
        var response = new MockHttpServletResponse();
        var chain = new MockFilterChain() {
            @Override public void doFilter(jakarta.servlet.ServletRequest req, jakarta.servlet.ServletResponse res) {
                var auth = SecurityContextHolder.getContext().getAuthentication();
                try {
                    String body = new String(req.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
                    seen.set(new Object[]{auth, body});
                } catch (java.io.IOException e) {
                    throw new IllegalStateException(e);
                }
            }
        };
        new ReportRenderFilter(() -> tickets, renderPort).doFilter(request, response, chain);
        return response;
    }

    private static MockHttpServletRequest request(String method, String path) {
        var r = new MockHttpServletRequest(method, "/capisco" + path);
        r.setContextPath("/capisco");
        return r;
    }

    @Test
    @DisplayName(
            "The ticket only opens the session; the session only reaches the print view's calls of"
                + " its page")
    void scope() throws Exception {
        var t = issue(812);
        var seen = new AtomicReference<Object>();

        var wrongPlace = request("GET", "/api/reports/render/context");
        wrongPlace.addHeader(ReportRenderFilter.TICKET_HEADER, t.ticket());
        assertEquals(403, call(wrongPlace, seen).getStatus());
        assertNull(seen.get());

        var open = request("POST", "/api/reports/render/session");
        open.addHeader(ReportRenderFilter.TICKET_HEADER, t.ticket());
        assertEquals(200, call(open, seen).getStatus());
        var auth = (ReportRenderAuthentication) ((Object[]) seen.get())[0];
        assertEquals(ReportRenderAuthentication.Phase.TICKET, auth.phase());
        assertEquals("anna", auth.getName());
        assertTrue(
                auth.getAuthorities().stream().noneMatch(a -> a.getAuthority().contains("ADMIN")),
                "never broader than the request");
        assertNull(
                SecurityContextHolder.getContext().getAuthentication(),
                "nothing stays on the thread");

        String session = tickets.sessionToken(renders.findById(t.id()).orElseThrow());
        for (String[] allowed :
                new String[][] {
                    {"GET", "/api/reports/render/context"},
                    {"POST", "/api/appbuilder/v2/pages/812/run"},
                    {"POST", "/api/appbuilder/v2/pages/812/chart"},
                    {"GET", "/api/translations/de"},
                    {"POST", "/api/reports/render/status"}
                }) {
            seen.set(null);
            var r = request(allowed[0], allowed[1]);
            r.addHeader(ReportRenderFilter.SESSION_HEADER, session);
            r.setContent("{}".getBytes(StandardCharsets.UTF_8));
            assertEquals(200, call(r, seen).getStatus(), allowed[1]);
            assertNotNull(seen.get(), allowed[1]);
        }
        var layout = request("GET", "/api/appbuilder/v2/pages/812/layout");
        layout.setParameter("published", "true");
        layout.addHeader(ReportRenderFilter.SESSION_HEADER, session);
        assertEquals(200, call(layout, seen).getStatus());

        for (String[] refused :
                new String[][] {
                    {"GET", "/api/appbuilder/v2/pages/812/layout"},
                    {"POST", "/api/appbuilder/v2/pages/813/run"},
                    {"POST", "/api/appbuilder/v2/pages/812/chart/drill"},
                    {"POST", "/api/reports/812/pdf"},
                    {"GET", "/api/users"},
                    {"POST", "/api/datasets/45/query"},
                    {"POST", "/api/appbuilder/v2/chart/preview"},
                    {"PUT", "/api/appbuilder/v2/pages/812/layout"},
                    {"POST", "/api/reports/render/session"}
                }) {
            seen.set(null);
            var r = request(refused[0], refused[1]);
            r.addHeader(ReportRenderFilter.SESSION_HEADER, session);
            assertEquals(403, call(r, seen).getStatus(), refused[0] + " " + refused[1]);
            assertNull(seen.get(), "never reaches the endpoint: " + refused[1]);
        }

        var forged = request("GET", "/api/reports/render/context");
        forged.addHeader(
                ReportRenderFilter.SESSION_HEADER,
                session.substring(0, session.length() - 2) + "xx");
        assertEquals(401, call(forged, seen).getStatus());
    }

    @Test
    @DisplayName(
            "During a render the server fixes report.* values; the browser cannot change or add"
                + " them")
    void boundValues() throws Exception {
        var t = issue(812);
        tickets.redeem(t.ticket());
        String session = tickets.sessionToken(renders.findById(t.id()).orElseThrow());
        var r = request("POST", "/api/appbuilder/v2/pages/812/run");
        r.addHeader(ReportRenderFilter.SESSION_HEADER, session);
        r.setContent(
                ("{\"template\":\"select"
                     + " 1\",\"values\":{\"report.tenant\":99,\"report.extra\":\"x\",\"status\":\"cancelled\"}}")
                        .getBytes(StandardCharsets.UTF_8));
        var seen = new AtomicReference<Object>();
        assertEquals(200, call(r, seen).getStatus());
        JsonNode body = new ObjectMapper().readTree((String) ((Object[]) seen.get())[1]);
        assertEquals(7, body.path("values").path("report.tenant").asInt());
        assertEquals(
                "between 2026-10-01 and 2026-11-01",
                body.path("values").path("report.period").asText());
        assertFalse(body.path("values").has("report.extra"));
        assertEquals(
                "cancelled", body.path("values").path("status").asText(), "other page values stay");
        assertEquals("select 1", body.path("template").asText());
    }

    @Test
    @DisplayName("Requests without the render headers are not touched")
    void inert() throws Exception {
        var seen = new AtomicReference<Object>();
        var r = request("GET", "/api/users");
        assertEquals(200, call(r, seen).getStatus());
        assertNull(((Object[]) seen.get())[0]);
    }

    @Test
    @DisplayName(
            "With its own port: render credentials only there, and there no sign-in proxy identity"
                + " and no other API")
    void ownPort() throws Exception {
        var t = issue(812);
        tickets.redeem(t.ticket());
        String session = tickets.sessionToken(renders.findById(t.id()).orElseThrow());
        var seen = new AtomicReference<Object>();

        var onMainPort = request("GET", "/api/reports/render/context");
        onMainPort.setLocalPort(8081);
        onMainPort.addHeader(ReportRenderFilter.SESSION_HEADER, session);
        assertEquals(401, call(onMainPort, seen, 8084).getStatus(), "never through the main port");

        var borrowed = request("GET", "/api/reports/render/context");
        borrowed.setLocalPort(8084);
        borrowed.addHeader(ReportRenderFilter.SESSION_HEADER, session);
        borrowed.addHeader("X-Remote-User", "admin");
        assertEquals(
                400,
                call(borrowed, seen, 8084).getStatus(),
                "page script cannot claim a sign-in proxy identity");

        var bearer = request("GET", "/api/users");
        bearer.setLocalPort(8084);
        bearer.addHeader("Authorization", "Bearer x.y.z");
        assertEquals(400, call(bearer, seen, 8084).getStatus());

        var api = request("GET", "/api/users");
        api.setLocalPort(8084);
        assertEquals(404, call(api, seen, 8084).getStatus());
        assertNull(seen.get());

        var ui = request("GET", "/reports/812/print");
        ui.setLocalPort(8084);
        assertEquals(200, call(ui, seen, 8084).getStatus(), "the print view's files are served");
        assertNotNull(seen.get());

        seen.set(null);
        var ok = request("GET", "/api/reports/render/context");
        ok.setLocalPort(8084);
        ok.addHeader(ReportRenderFilter.SESSION_HEADER, session);
        assertEquals(200, call(ok, seen, 8084).getStatus());
        assertInstanceOf(ReportRenderAuthentication.class, ((Object[]) seen.get())[0]);

        var mainPort = request("GET", "/api/users");
        mainPort.setLocalPort(8081);
        seen.set(null);
        assertEquals(
                200,
                call(mainPort, seen, 8084).getStatus(),
                "the main port is untouched without render headers");
    }
}
