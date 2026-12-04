package ai.octryx.capisco.reports;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.reports.check.ReportCheckService;
import ai.octryx.capisco.reports.render.ReportRenderAuthentication;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Report endpoints. */
@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final ReportService reports;
    private final ReportCheckService checks;
    private final ReportPages pages;

    public ReportController(ReportService reports, ReportCheckService checks, ReportPages pages) {
        this.reports = reports;
        this.checks = checks;
        this.pages = pages;
    }

    /** Body of parameters/resolve and pdf. */
    public record ParamsRequest(Map<String, Object> params, String language, String version, String timeZone) {
        /** Without a time zone: {@code app.default-time-zone} applies. */
        public ParamsRequest(Map<String, Object> params, String language, String version) {
            this(params, language, version, null);
        }
    }

    /** Body of render/status. */
    public record StatusRequest(String state, String message, Integer pages) {
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public List<Map<String, Object>> list() {
        rejectRender();
        return reports.list();
    }

    @PostMapping("/{pageId}/parameters/resolve")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public Map<String, Object> resolve(@PathVariable Long pageId, @RequestBody(required = false) ParamsRequest body) {
        rejectRender();
        ParamsRequest b = body == null ? new ParamsRequest(null, null, null) : body;
        return reports.resolveParameters(pageId, b.params(), b.language(), b.version(), b.timeZone());
    }

    @PostMapping("/{pageId}/pdf")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<StreamingResponseBody> pdf(@PathVariable Long pageId, @RequestBody(required = false) ParamsRequest body) {
        rejectRender();
        ParamsRequest b = body == null ? new ParamsRequest(null, null, null) : body;
        ReportService.Pdf pdf = reports.pdf(pageId, b.params(), b.language(), b.timeZone());
        StreamingResponseBody stream = out -> {
            try {
                Files.copy(pdf.file(), out);
            } finally {
                Files.deleteIfExists(pdf.file());
            }
        };
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentLength(pdf.bytes());
        headers.setContentDisposition(ContentDisposition.attachment().filename(pdf.filename(), StandardCharsets.UTF_8).build());
        if (pdf.pages() != null) headers.add("X-Report-Pages", String.valueOf(pdf.pages()));
        headers.add("X-Report-Render-Ms", String.valueOf(pdf.renderMs()));
        headers.add("X-Report-Sha256", pdf.sha256());
        headers.add("X-Report-Version", pdf.version());
        headers.add(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "X-Report-Pages, X-Report-Render-Ms, X-Report-Sha256, X-Report-Version, Content-Disposition");
        return ResponseEntity.ok().headers(headers).body(stream);
    }

    @GetMapping("/{pageId}/check")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public Map<String, Object> check(@PathVariable Long pageId, @RequestParam(required = false) String version) {
        rejectRender();
        ReportPages.Page page = pages.page(pageId).orElseThrow(() -> new ReportException(org.springframework.http.HttpStatus.NOT_FOUND,
                "report.notFound", "No such page"));
        if ("published".equals(version)) {
            pages.require(pageId, Permission.VIEW);
            return checks.check(pageId, "published", reports.published(page));
        }
        pages.require(pageId, Permission.EDIT);
        return checks.check(pageId, "draft", ReportLayout.parse(pages.workingLayout(page)));
    }

    @PostMapping("/{pageId}/check")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public Map<String, Object> checkLayout(@PathVariable Long pageId, @RequestBody String layoutJson) {
        rejectRender();
        pages.page(pageId).orElseThrow(() -> new ReportException(org.springframework.http.HttpStatus.NOT_FOUND,
                "report.notFound", "No such page"));
        pages.require(pageId, Permission.EDIT);
        JsonNode layout;
        try {
            layout = JSON.readTree(layoutJson);
        } catch (Exception e) {
            throw new ReportException(org.springframework.http.HttpStatus.BAD_REQUEST, "report.layoutInvalid", "The layout is not JSON");
        }
        return checks.check(pageId, "unsaved", layout);
    }

    // ------------------------------------------------------------------ render session (renderer only)

    @PostMapping("/render/session")
    @PreAuthorize("isAuthenticated()") // and a render ticket / session, checked below
    public Map<String, Object> session() {
        ReportRenderAuthentication auth = ReportRenderAuthentication.current();
        if (auth == null || auth.phase() != ReportRenderAuthentication.Phase.TICKET) {
            throw new ReportException(org.springframework.http.HttpStatus.UNAUTHORIZED, "report.render.ticketInvalid",
                    "A render ticket is required");
        }
        return reports.openSession(auth);
    }

    @GetMapping("/render/context")
    @PreAuthorize("isAuthenticated()") // and a render ticket / session, checked below
    public Map<String, Object> context() {
        return reports.renderContext(session("context"));
    }

    @PostMapping("/render/status")
    @PreAuthorize("isAuthenticated()") // and a render ticket / session, checked below
    public Map<String, Object> status(@RequestBody StatusRequest body) {
        ReportRenderAuthentication auth = session("status");
        reports.status(auth, body == null ? null : body.state(), body == null ? null : body.message(), body == null ? null : body.pages());
        return Map.of("ok", true);
    }

    private static ReportRenderAuthentication session(String what) {
        ReportRenderAuthentication auth = ReportRenderAuthentication.current();
        if (auth == null || auth.phase() != ReportRenderAuthentication.Phase.SESSION) {
            throw new ReportException(org.springframework.http.HttpStatus.FORBIDDEN, "report.render.outOfScope",
                    "Only a render session may read the render " + what);
        }
        return auth;
    }

    /** The user endpoints are not for a render session (the filter's scope already refuses them; belt and braces). */
    private static void rejectRender() {
        if (ReportRenderAuthentication.current() != null) {
            throw new ReportException(org.springframework.http.HttpStatus.FORBIDDEN, "report.render.outOfScope",
                    "Not available to a render session");
        }
    }

    @ExceptionHandler(ReportException.class)
    public ResponseEntity<Map<String, Object>> problem(ReportException e) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", e.code());
        body.put("message", e.getMessage());
        body.putAll(e.extra());
        var response = ResponseEntity.status(e.status());
        if (e.extra().get("retryAfter") != null) response.header(HttpHeaders.RETRY_AFTER, String.valueOf(e.extra().get("retryAfter")));
        return response.body(body);
    }
}
