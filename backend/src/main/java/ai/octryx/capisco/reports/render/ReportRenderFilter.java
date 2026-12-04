package ai.octryx.capisco.reports.render;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.function.Supplier;

/**
 * Authenticates the renderer: a render ticket opens the session once, the session token passes only {@link ReportRenderScope}.
 * The ticket's resolved {@code report.*} values replace the body's; not a bean, registered in the security chain only.
 */
public class ReportRenderFilter extends OncePerRequestFilter {

    public static final String TICKET_HEADER = "X-Capisco-Render-Ticket";
    public static final String SESSION_HEADER = "X-Capisco-Render";
    static final int MAX_BODY = 2 * 1024 * 1024;

    private static final Logger log = LoggerFactory.getLogger(ReportRenderFilter.class);
    private static final ObjectMapper JSON = new ObjectMapper();

    private final Supplier<ReportRenderTickets> tickets;
    private final int renderPort;

    /** @param renderPort the renderer's own port (0 = none: render headers accepted on any port, local development) */
    public ReportRenderFilter(Supplier<ReportRenderTickets> tickets, int renderPort) {
        this.tickets = tickets;
        this.renderPort = renderPort;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String ticket = request.getHeader(TICKET_HEADER);
        String session = request.getHeader(SESSION_HEADER);
        String path = request.getRequestURI().substring(request.getContextPath().length());
        String method = request.getMethod();
        if (renderPort > 0) {
            boolean onRenderPort = request.getLocalPort() == renderPort;
            if (!onRenderPort) {
                if (ticket != null || session != null) {
                    refuse(response, 401, "report.render.ticketInvalid", "Render credentials are not valid on this port");
                    return;
                }
                chain.doFilter(request, response);
                return;
            }
            // ---- the renderer's port: no other identity exists here
            for (String name : java.util.Collections.list(request.getHeaderNames())) {
                String n = name.toLowerCase(java.util.Locale.ROOT);
                if (n.startsWith("x-remote-") || n.equals("authorization")) {
                    refuse(response, 400, "report.render.foreignIdentity", "Other identities are refused on this port");
                    return;
                }
            }
            if (request.getParameter("token") != null) {
                refuse(response, 400, "report.render.foreignIdentity", "Other identities are refused on this port");
                return;
            }
            if (ticket == null && session == null) {
                boolean userInterface = ("GET".equals(method) || "HEAD".equals(method))
                        && !ai.octryx.capisco.ui.BasePath.isBackendPath(path);
                if (!userInterface) {
                    refuse(response, 404, "report.render.notHere", "Not available on this port");
                    return;
                }
                chain.doFilter(request, response);
                return;
            }
        } else if (ticket == null && session == null) {
            chain.doFilter(request, response);
            return;
        }
        if (ticket != null && session != null) {
            refuse(response, 400, "report.render.ambiguous", "Send either the ticket or the session token");
            return;
        }
        try {
            if (ticket != null) {
                if (!"POST".equals(method) || !ReportRenderScope.SESSION_PATH.equals(path)) {
                    refuse(response, 403, "report.render.outOfScope", "A render ticket is only accepted by " + ReportRenderScope.SESSION_PATH);
                    return;
                }
                ReportRender render = tickets.get().redeem(ticket);
                SecurityContextHolder.getContext().setAuthentication(
                        new ReportRenderAuthentication(render, ReportRenderAuthentication.Phase.TICKET));
                chain.doFilter(request, response);
                return;
            }
            ReportRender render = tickets.get().session(session);
            if (!ReportRenderScope.allows(method, path, request.getParameter("published"), render.getPageId())) {
                log.info("Render session {} refused for {} {}", render.getId(), method, path);
                refuse(response, 403, "report.render.outOfScope", "Not available to a render session");
                return;
            }
            SecurityContextHolder.getContext().setAuthentication(
                    new ReportRenderAuthentication(render, ReportRenderAuthentication.Phase.SESSION));
            HttpServletRequest forwarded = ReportRenderScope.carriesValues(method, path)
                    ? withBoundValues(request, render) : request;
            if (forwarded == null) {
                refuse(response, 400, "report.render.badBody", "The request body is not a JSON object");
                return;
            }
            chain.doFilter(forwarded, response);
        } catch (ReportRenderTickets.InvalidTicket e) {
            log.info("Render ticket refused for {} {}: {}", method, path, e.getMessage());
            refuse(response, 401, "report.render.ticketInvalid", "The render ticket is not valid");
        } finally {
            if (SecurityContextHolder.getContext().getAuthentication() instanceof ReportRenderAuthentication) {
                SecurityContextHolder.clearContext();
            }
        }
    }

    /** The request with the ticket's report.* values put over what the body names (null: body unusable). */
    static HttpServletRequest withBoundValues(HttpServletRequest request, ReportRender render) throws IOException {
        byte[] raw = request.getInputStream().readNBytes(MAX_BODY + 1);
        if (raw.length > MAX_BODY) return null;
        JsonNode body;
        try {
            body = raw.length == 0 ? JSON.createObjectNode() : JSON.readTree(raw);
        } catch (Exception e) {
            return null;
        }
        if (body == null || !body.isObject()) return null;
        JsonNode bound = JSON.readTree(render.getParamsJson()).path("values");
        ObjectNode values = body.path("values").isObject() ? (ObjectNode) body.get("values") : JSON.createObjectNode();
        // nothing of the browser's under report.* survives: a name the ticket does not bind is removed
        java.util.List<String> names = new java.util.ArrayList<>();
        values.fieldNames().forEachRemaining(names::add);
        for (String name : names) {
            if (name.startsWith("report.")) values.remove(name);
        }
        bound.fields().forEachRemaining(e -> values.set(e.getKey(), e.getValue()));
        ((ObjectNode) body).set("values", values);
        byte[] rewritten = JSON.writeValueAsBytes(body);
        return new BodyRequest(request, rewritten);
    }

    private static void refuse(HttpServletResponse response, int status, String code, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write(JSON.writeValueAsString(java.util.Map.of("error", code, "message", message)));
    }

    /** A request whose body is the given bytes. */
    static final class BodyRequest extends HttpServletRequestWrapper {
        private final byte[] body;

        BodyRequest(HttpServletRequest request, byte[] body) {
            super(request);
            this.body = body;
        }

        @Override
        public ServletInputStream getInputStream() {
            ByteArrayInputStream in = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override public boolean isFinished() { return in.available() == 0; }
                @Override public boolean isReady() { return true; }
                @Override public void setReadListener(ReadListener listener) { throw new UnsupportedOperationException(); }
                @Override public int read() { return in.read(); }
                @Override public int read(byte[] b, int off, int len) { return in.read(b, off, len); }
            };
        }

        @Override
        public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(new ByteArrayInputStream(body), StandardCharsets.UTF_8));
        }

        @Override
        public int getContentLength() {
            return body.length;
        }

        @Override
        public long getContentLengthLong() {
            return body.length;
        }

        @Override
        public String getCharacterEncoding() {
            return "UTF-8";
        }
    }
}
