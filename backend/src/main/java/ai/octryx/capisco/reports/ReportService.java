package ai.octryx.capisco.reports;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.reports.brand.ReportBrandService;
import ai.octryx.capisco.reports.render.PdfRenderer;
import ai.octryx.capisco.reports.render.ReportRender;
import ai.octryx.capisco.reports.render.ReportRenderAuthentication;
import ai.octryx.capisco.reports.render.ReportRenderTickets;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;

import static ai.octryx.capisco.reports.ReportFormat.*;

/**
 * Reports on top of App Builder pages: the list, parameters, the PDF and the render
 * session's context. The PDF is made by the renderer opening the published page's print view with a render ticket
 * of the requesting user - so it shows exactly what this user may see.
 */
@Service
public class ReportService {

    private static final ObjectMapper JSON = ReportFormat.JSON;

    /** A finished PDF in a temporary file (the caller streams and deletes it). */
    public record Pdf(Path file, long bytes, Integer pages, long renderMs, String sha256, String filename, String version) {
    }

    private final ReportPages pages;
    private final ReportTenants tenants;
    private final ReportBrandService brands;
    private final ReportRenderTickets tickets;
    private final PdfRenderer renderer;
    private final Clock clock;
    private final String appUrl;
    private final Semaphore slots;
    private final ReportPdfMaker pdfMaker;
    private final Set<String> busyUsers = ConcurrentHashMap.newKeySet();
    private java.time.ZoneId defaultZone = ReportParameters.DEFAULT_ZONE;

    /** {@code app.default-time-zone}: the zone of period presets when the caller names none (default UTC). */
    @Autowired(required = false)
    void setDefaultTimeZone(@Value("${app.default-time-zone:UTC}") String zone) {
        this.defaultZone = zoneOr(zone, ReportParameters.DEFAULT_ZONE);
    }

    @Autowired
    public ReportService(ReportPages pages, ReportTenants tenants, ReportBrandService brands, ReportRenderTickets tickets,
                         PdfRenderer renderer, AuditTrailService audit,
                         @Value("${capisco.reports.render.app-url:}") String appUrl,
                         @Value("${capisco.reports.render.timeout:90s}") Duration timeout,
                         @Value("${capisco.reports.render.max-bytes:52428800}") long maxBytes,
                         @Value("${capisco.reports.render.max-concurrent:2}") int maxConcurrent) {
        this(pages, tenants, brands, tickets, renderer, audit, Clock.systemUTC(), appUrl, timeout, maxBytes, maxConcurrent);
    }

    ReportService(ReportPages pages, ReportTenants tenants, ReportBrandService brands, ReportRenderTickets tickets,
                  PdfRenderer renderer, AuditTrailService audit, Clock clock, String appUrl, Duration timeout,
                  long maxBytes, int maxConcurrent) {
        this.pages = pages;
        this.tenants = tenants;
        this.brands = brands;
        this.tickets = tickets;
        this.renderer = renderer;
        this.clock = clock;
        this.appUrl = appUrl == null ? "" : appUrl.trim().replaceAll("/+$", "");
        this.slots = new Semaphore(Math.max(1, maxConcurrent));
        this.pdfMaker = new ReportPdfMaker(tickets, renderer, audit, clock, this.appUrl, timeout, maxBytes);
    }

    // ------------------------------------------------------------------ list

    public List<Map<String, Object>> list() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (ReportPages.Page p : pages.viewable()) {
            // a reader (no EDIT - every tenant user) sees published reports only, never a draft or its version
            boolean canEdit = pages.can(p.id(), Permission.EDIT);
            JsonNode published = p.activeVersion() != null ? ReportLayout.parse(pages.layout(p.id(), p.activeVersion())) : null;
            boolean publishedReport = published != null && ReportLayout.isReport(published);
            JsonNode shown;
            if (canEdit) {
                JsonNode working = ReportLayout.parse(pages.workingLayout(p));
                if (!ReportLayout.isReport(working) && !publishedReport) continue;
                shown = publishedReport ? published : working;
            } else {
                if (!publishedReport) continue;
                shown = published;
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.id());
            m.put("name", p.name());
            m.put("slug", p.slug());
            m.put("applicationId", p.applicationId());
            m.put("designId", p.designId());
            m.put("owner", p.owner());
            m.put("activeVersion", p.activeVersion());
            m.put("activeVersionLabel", label(p.activeVersion()));
            m.put("draftVersion", canEdit ? p.draftVersion() : null);
            m.put("draftVersionLabel", canEdit ? label(p.draftVersion()) : null);
            m.put("canEdit", canEdit);
            m.put("publishedAt", p.publishedAt());
            m.put("publishedBy", p.publishedBy());
            m.put("title", ReportLayout.title(shown, p.name()));
            JsonNode summary = ReportLayout.summary(shown);
            m.put("paper", JSON.convertValue(summary.get("paper"), Map.class));
            m.put("parameters", JSON.convertValue(summary.get("parameters"), List.class));
            out.add(m);
        }
        return out;
    }

    // ------------------------------------------------------------------ parameters

    /** Checks and resolves parameters for the screen ({@code version}: published, or draft with EDIT). */
    public Map<String, Object> resolveParameters(Long pageId, Map<String, Object> params, String language, String version) {
        return resolveParameters(pageId, params, language, version, null);
    }

    /** As above; {@code timeZone} (the caller's, an IANA id) wins over {@code app.default-time-zone}. */
    public Map<String, Object> resolveParameters(Long pageId, Map<String, Object> params, String language, String version,
                                                 String timeZone) {
        ReportPages.Page page = pages.page(pageId).orElseThrow(() -> notFound());
        boolean draft = "draft".equals(version);
        pages.require(pageId, draft ? Permission.EDIT : Permission.VIEW);
        JsonNode layout = draft ? ReportLayout.parse(pages.workingLayout(page)) : published(page);
        if (!ReportLayout.isReport(layout)) throw notFound();
        ReportParameters.Resolved r = resolve(layout, params, language(language), zoneOr(timeZone, defaultZone));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("parameters", r.parameters());
        out.put("values", r.values());
        out.put("definitions", JSON.convertValue(ReportLayout.settings(layout).path("parameters"), List.class));
        return out;
    }

    private ReportParameters.Resolved resolve(JsonNode layout, Map<String, Object> params, String language,
                                              java.time.ZoneId zone) {
        try {
            return ReportParameters.resolve(ReportLayout.parameters(layout), params, language, clock, zone, tenants);
        } catch (ReportParameters.Invalid e) {
            throw new ReportException(HttpStatus.BAD_REQUEST, "report.params.invalid", e.getMessage(), Map.of("problems", e.problems()));
        }
    }

    // ------------------------------------------------------------------ PDF

    public Pdf pdf(Long pageId, Map<String, Object> params, String requestedLanguage) {
        return pdf(pageId, params, requestedLanguage, null);
    }

    /** As above; {@code timeZone} (the caller's, an IANA id) wins over {@code app.default-time-zone}. */
    public Pdf pdf(Long pageId, Map<String, Object> params, String requestedLanguage, String timeZone) {
        ReportPages.Page page = pages.page(pageId).orElseThrow(() -> notFound());
        pages.require(pageId, Permission.VIEW);
        if (page.activeVersion() == null) {
            throw new ReportException(HttpStatus.NOT_FOUND, "report.notPublished", "The report has no published version");
        }
        JsonNode layout = published(page);
        if (!ReportLayout.isReport(layout)) throw notFound();
        String language = language(requestedLanguage);
        java.time.ZoneId zone = zoneOr(timeZone, defaultZone);
        ReportParameters.Resolved resolved = resolve(layout, params, language, zone);
        if (!renderer.available() || appUrl.isEmpty()) {
            throw new ReportException(HttpStatus.SERVICE_UNAVAILABLE, "report.renderer.unavailable", "PDF rendering is not configured");
        }
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        if (!busyUsers.add(username)) {
            throw new ReportException(HttpStatus.TOO_MANY_REQUESTS, "report.render.busy", "A PDF of yours is being made already",
                    Map.of("retryAfter", 10));
        }
        try {
            if (!slots.tryAcquire()) {
                throw new ReportException(HttpStatus.TOO_MANY_REQUESTS, "report.render.busy", "Too many PDFs are being made right now",
                        Map.of("retryAfter", 10));
            }
            try {
                return pdfMaker.render(page, layout, resolved, language, zone, username);
            } finally {
                slots.release();
            }
        } finally {
            busyUsers.remove(username);
        }
    }

    // ------------------------------------------------------------------ render session

    /** The context of the print view in render mode. */
    public Map<String, Object> renderContext(ReportRenderAuthentication auth) {
        ReportRender r = tickets.find(auth.renderId()).orElseThrow(() -> notFound());
        ReportPages.Page page = pages.page(r.getPageId()).orElseThrow(() -> notFound());
        if (!r.getPageVersion().equals(page.activeVersion())) {
            throw new ReportException(HttpStatus.CONFLICT, "report.render.versionChanged",
                    "The report was published again while the PDF was being made");
        }
        JsonNode layout = published(page);
        JsonNode bound = read(r.getParamsJson());
        JsonNode settings = ReportLayout.settings(layout);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pageId", page.id());
        out.put("version", page.activeVersion());
        out.put("displayVersion", label(page.activeVersion()));
        out.put("name", page.name());
        out.put("title", ReportLayout.title(layout, page.name()));
        out.put("language", r.getLanguage());
        out.put("timeZone", bound.path("timeZone").asText(defaultZone.getId()));
        out.put("generatedAt", r.getCreatedAt());
        out.put("parameters", JSON.convertValue(bound.path("parameters"), Map.class));
        out.put("values", JSON.convertValue(bound.path("values"), Map.class));
        out.put("brand", brands.forRender(settings.path("brand").path("profile").asText("auto"), r.getTenantId()));
        out.put("report", JSON.convertValue(settings, Map.class));
        return out;
    }

    /** Uses the ticket's session: token + context. */
    public Map<String, Object> openSession(ReportRenderAuthentication auth) {
        ReportRender r = tickets.find(auth.renderId()).orElseThrow(() -> notFound());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("token", tickets.sessionToken(r));
        out.put("expiresAt", r.getSessionExpiresAt());
        out.put("context", renderContext(auth));
        return out;
    }

    public void status(ReportRenderAuthentication auth, String state, String message, Integer pageCount) {
        if (!"ready".equals(state) && !"error".equals(state)) {
            throw new ReportException(HttpStatus.BAD_REQUEST, "report.render.badStatus", "state must be ready or error");
        }
        tickets.status(auth.renderId(), state, message, pageCount);
    }

    // ------------------------------------------------------------------ helpers

    JsonNode published(ReportPages.Page page) {
        if (!pages.onThisStage(page)) throw notFound();
        JsonNode layout = pages.publishedLayout(page);
        if (layout == null) throw new ReportException(HttpStatus.NOT_FOUND, "report.notPublished", "The report has no published version");
        return layout;
    }

    private static ReportException notFound() {
        return new ReportException(HttpStatus.NOT_FOUND, "report.notFound", "No such report");
    }
}
