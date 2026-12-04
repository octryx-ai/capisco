package ai.octryx.capisco.reports;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.reports.render.PdfRenderer;
import ai.octryx.capisco.reports.render.ReportRender;
import ai.octryx.capisco.reports.render.ReportRenderTickets;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.IOException;
import java.io.OutputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.DigestOutputStream;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import static ai.octryx.capisco.reports.ReportFormat.*;

/** Makes one PDF: issues the render ticket, lets the renderer open the print view, checks and audits the result. */
final class ReportPdfMaker {

    private static final Logger log = LoggerFactory.getLogger(ReportService.class);

    private final ReportRenderTickets tickets;
    private final PdfRenderer renderer;
    private final AuditTrailService audit;
    private final Clock clock;
    private final String appUrl;
    private final Duration timeout;
    private final long maxBytes;

    ReportPdfMaker(ReportRenderTickets tickets, PdfRenderer renderer, AuditTrailService audit, Clock clock,
                   String appUrl, Duration timeout, long maxBytes) {
        this.tickets = tickets;
        this.renderer = renderer;
        this.audit = audit;
        this.clock = clock;
        this.appUrl = appUrl;
        this.timeout = timeout;
        this.maxBytes = maxBytes;
    }

    ReportService.Pdf render(ReportPages.Page page, JsonNode layout, ReportParameters.Resolved resolved, String language,
                       java.time.ZoneId zone, String username) {
        Map<String, Object> bound = new LinkedHashMap<>();
        bound.put("parameters", resolved.parameters());
        bound.put("values", resolved.values());
        bound.put("timeZone", zone.getId());
        String paramsJson = write(bound);
        String paramsSha = sha256(write(new TreeMap<>(resolved.values())).getBytes(StandardCharsets.UTF_8));
        List<String> authorities = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .map(GrantedAuthority::getAuthority).filter(a -> a != null && !a.contains(",")).toList();
        ReportRenderTickets.Issued ticket = tickets.issue(username, authorities, page.id(), page.activeVersion(), paramsJson,
                paramsSha, resolved.tenantId(), language);
        String title = ReportLayout.title(layout, page.name());
        String url = appUrl + "/reports/" + page.id() + "/print?rt=" + URLEncoder.encode(ticket.ticket(), StandardCharsets.UTF_8);
        String version = label(page.activeVersion());
        String period = periodText(resolved.parameters());
        long start = clock.millis();
        Path file = null;
        try {
            file = Files.createTempFile("capisco-report-", ".pdf");
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long bytes;
            try (OutputStream out = new DigestOutputStream(Files.newOutputStream(file), digest)) {
                bytes = renderer.render(new PdfRenderer.Job(url, title, timeout, maxBytes, ticket.id()), out);
            }
            long ms = clock.millis() - start;
            tickets.finish(ticket.id());
            ReportRender row = tickets.find(ticket.id()).orElseThrow();
            if (row.getTicketUsedAt() == null) {
                throw new ReportException(HttpStatus.UNPROCESSABLE_ENTITY, "report.render.failed",
                        "The print view did not open (the render ticket was never used)");
            }
            if ("error".equals(row.getClientState())) {
                throw new ReportException(HttpStatus.UNPROCESSABLE_ENTITY, "report.render.failed",
                        row.getClientMessage() == null ? "The print view reported an error" : row.getClientMessage());
            }
            if (row.getClientState() == null) {
                log.warn("Report {} render {}: the print view reported no status", page.id(), ticket.id());
            }
            Integer pageCount = countPages(file);
            String sha = HexFormat.of().formatHex(digest.digest());
            audit.record("EXPORT", "REPORT_PDF", String.valueOf(page.id()), "PDF of report '" + title + "' version " + version
                    + ", tenant " + (resolved.tenantId() == null ? "all visible" : resolved.tenantId()) + (period == null ? "" : ", period " + period)
                    + ", params " + paramsSha.substring(0, 12) + ", " + (pageCount == null ? "?" : pageCount) + " pages, "
                    + bytes + " bytes, " + ms + " ms, sha256 " + sha + ", render " + ticket.id());
            Path done = file;
            file = null; // handed over to the caller
            return new ReportService.Pdf(done, bytes, pageCount, ms, sha, filename(title, resolved.parameters()), version);
        } catch (PdfRenderer.RenderException e) {
            auditFailure(page, version, paramsSha, ticket.id(), e.getMessage());
            throw switch (e.kind()) {
                case UNAVAILABLE -> new ReportException(HttpStatus.SERVICE_UNAVAILABLE, "report.renderer.unavailable", e.getMessage());
                case TIMEOUT -> new ReportException(HttpStatus.GATEWAY_TIMEOUT, "report.render.timeout", e.getMessage());
                case TOO_LARGE -> new ReportException(HttpStatus.PAYLOAD_TOO_LARGE, "report.pdf.tooLarge", e.getMessage());
                case FAILED -> failedOrReported(ticket.id(), e.getMessage());
            };
        } catch (ReportException e) {
            auditFailure(page, version, paramsSha, ticket.id(), e.getMessage());
            throw e;
        } catch (IOException | java.security.NoSuchAlgorithmException e) {
            auditFailure(page, version, paramsSha, ticket.id(), e.getMessage());
            throw new ReportException(HttpStatus.INTERNAL_SERVER_ERROR, "report.render.failed", "The PDF could not be written");
        } finally {
            tickets.finish(ticket.id());
            if (file != null) {
                try {
                    Files.deleteIfExists(file);
                } catch (IOException ignored) {
                    // temp file of a failed render
                }
            }
        }
    }

    /** A renderer failure, unless the print view itself reported the error (then its message, 422). */
    private ReportException failedOrReported(String renderId, String rendererMessage) {
        ReportRender row = tickets.find(renderId).orElse(null);
        if (row != null && "error".equals(row.getClientState())) {
            return new ReportException(HttpStatus.UNPROCESSABLE_ENTITY, "report.render.failed",
                    row.getClientMessage() == null ? "The print view reported an error" : row.getClientMessage());
        }
        return new ReportException(HttpStatus.BAD_GATEWAY, "report.renderer.failed", rendererMessage);
    }

    private void auditFailure(ReportPages.Page page, String version, String paramsSha, String renderId, String message) {
        audit.record("EXPORT_FAILED", "REPORT_PDF", String.valueOf(page.id()), "PDF of report version " + version + " failed: "
                + (message == null ? "" : message.substring(0, Math.min(300, message.length()))) + " (params "
                + paramsSha.substring(0, 12) + ", render " + renderId + ")");
    }
}
