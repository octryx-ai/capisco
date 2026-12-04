package ai.octryx.capisco.reports.render;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Collection;
import java.util.HexFormat;
import java.util.Optional;

/**
 * Render tickets let the headless renderer open the print view of one page with the rights of the requesting user:
 * bound to user, authorities, page, version, parameters, language and a 60 s expiry, HMAC-signed and usable once
 * through a conditional UPDATE. Using a ticket opens a 120 s render session whose token {@link ReportRenderFilter}
 * admits only for the print view's own calls.
 */
@Service
public class ReportRenderTickets {

    static final String TICKET_PREFIX = "rt1";
    static final String SESSION_PREFIX = "rs1";

    /** Ticket or session token not acceptable (401 report.render.ticketInvalid). */
    public static final class InvalidTicket extends RuntimeException {
        public InvalidTicket(String message) {
            super(message);
        }
    }

    public record Issued(String id, String ticket, Instant expiresAt) {
    }

    private final ReportRenderRepository renders;
    private final byte[] key;
    private final Clock clock;
    private final Duration ticketTtl;
    private final Duration sessionTtl;
    private final SecureRandom random = new SecureRandom();

    @Autowired
    public ReportRenderTickets(ReportRenderRepository renders,
                               @Value("${app.jwt.secret}") String jwtSecret,
                               @Value("${capisco.reports.render.ticket-ttl:60s}") Duration ticketTtl,
                               @Value("${capisco.reports.render.session-ttl:120s}") Duration sessionTtl) {
        this(renders, deriveKey(jwtSecret), Clock.systemUTC(), ticketTtl, sessionTtl);
    }

    ReportRenderTickets(ReportRenderRepository renders, byte[] key, Clock clock, Duration ticketTtl, Duration sessionTtl) {
        this.renders = renders;
        this.key = key;
        this.clock = clock;
        this.ticketTtl = ticketTtl;
        this.sessionTtl = sessionTtl;
    }

    /** A key of its own for render tickets, derived from the JWT secret (HMAC-SHA256 over a fixed label). */
    static byte[] deriveKey(String jwtSecret) {
        if (jwtSecret == null || jwtSecret.isBlank()) throw new IllegalStateException("app.jwt.secret is not set");
        byte[] secret;
        try {
            secret = Base64.getDecoder().decode(jwtSecret.trim());
        } catch (IllegalArgumentException e) {
            secret = jwtSecret.getBytes(StandardCharsets.UTF_8);
        }
        return hmac(secret, "capisco/report-render/v1");
    }

    @Transactional
    public Issued issue(String username, Collection<String> authorities, Long pageId, int version, String paramsJson,
                        String paramsSha256, Long tenantId, String language) {
        byte[] idBytes = new byte[16];
        random.nextBytes(idBytes);
        Instant now = clock.instant();
        ReportRender r = new ReportRender();
        r.setId(HexFormat.of().formatHex(idBytes));
        r.setUsername(username);
        r.setAuthorities(String.join(",", authorities));
        r.setPageId(pageId);
        r.setPageVersion(version);
        r.setParamsJson(paramsJson);
        r.setParamsSha256(paramsSha256);
        r.setTenantId(tenantId);
        r.setLanguage(language);
        r.setCreatedAt(now);
        r.setTicketExpiresAt(now.plus(ticketTtl));
        renders.saveAndFlush(r);
        return new Issued(r.getId(), TICKET_PREFIX + "." + r.getId() + "." + sign("ticket", r), r.getTicketExpiresAt());
    }

    /** Uses a ticket (once) and opens its render session. */
    @Transactional
    public ReportRender redeem(String ticket) {
        ReportRender r = verified(ticket, TICKET_PREFIX, "ticket");
        Instant now = clock.instant();
        if (renders.useTicket(r.getId(), now, now.plus(sessionTtl)) != 1) {
            throw new InvalidTicket("The ticket was used already or has expired");
        }
        return renders.findById(r.getId()).orElseThrow(() -> new InvalidTicket("Unknown ticket"));
    }

    /** The token of an open render session. */
    public String sessionToken(ReportRender r) {
        if (r.getSessionExpiresAt() == null) throw new InvalidTicket("No render session");
        return SESSION_PREFIX + "." + r.getId() + "." + sign("session", r);
    }

    /** The render a session token belongs to, while the session is open. */
    @Transactional(readOnly = true)
    public ReportRender session(String token) {
        ReportRender r = verified(token, SESSION_PREFIX, "session");
        Instant now = clock.instant();
        if (r.getTicketUsedAt() == null || r.getSessionExpiresAt() == null || !r.getSessionExpiresAt().isAfter(now)
                || r.getFinishedAt() != null) {
            throw new InvalidTicket("The render session has ended");
        }
        return r;
    }

    /** Ends the session (the PDF is done or failed); its token is refused from now on. */
    @Transactional
    public void finish(String id) {
        renders.findById(id).ifPresent(r -> {
            if (r.getFinishedAt() == null) {
                r.setFinishedAt(clock.instant());
                renders.save(r);
            }
        });
    }

    @Transactional
    public void status(String id, String state, String message, Integer pages) {
        renders.findById(id).ifPresent(r -> {
            r.setClientState(state);
            r.setClientMessage(message == null ? null : message.substring(0, Math.min(500, message.length())));
            r.setClientPages(pages);
            renders.save(r);
        });
    }

    @Transactional(readOnly = true)
    public Optional<ReportRender> find(String id) {
        return renders.findById(id);
    }

    // ------------------------------------------------------------------ signing

    private ReportRender verified(String token, String prefix, String purpose) {
        if (token == null) throw new InvalidTicket("No ticket");
        String[] parts = token.trim().split("\\.");
        if (parts.length != 3 || !parts[0].equals(prefix) || !parts[1].matches("[0-9a-f]{32}")) {
            throw new InvalidTicket("Malformed ticket");
        }
        ReportRender r = renders.findById(parts[1]).orElseThrow(() -> new InvalidTicket("Unknown ticket"));
        byte[] expected = sign(purpose, r).getBytes(StandardCharsets.US_ASCII);
        if (!MessageDigest.isEqual(expected, parts[2].getBytes(StandardCharsets.US_ASCII))) {
            throw new InvalidTicket("Bad signature");
        }
        return r;
    }

    /** HMAC over every claim the ticket is bound to (and, for a session, its own expiry). */
    String sign(String purpose, ReportRender r) {
        String claims = String.join("|", purpose, r.getId(), r.getUsername(), r.getAuthorities(),
                String.valueOf(r.getPageId()), String.valueOf(r.getPageVersion()), r.getParamsSha256(),
                String.valueOf(r.getTenantId()), r.getLanguage(), String.valueOf(r.getTicketExpiresAt().toEpochMilli()),
                "session".equals(purpose) ? String.valueOf(r.getSessionExpiresAt() == null ? 0 : r.getSessionExpiresAt().toEpochMilli()) : "");
        return Base64.getUrlEncoder().withoutPadding().encodeToString(hmac(key, claims));
    }

    private static byte[] hmac(byte[] key, String text) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(text.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException("HmacSHA256 not available", e);
        }
    }
}
