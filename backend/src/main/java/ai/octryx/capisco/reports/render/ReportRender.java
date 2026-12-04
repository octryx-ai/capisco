package ai.octryx.capisco.reports.render;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * One server-side rendering of a report: the claims its ticket is bound to (user, rights, page, version, resolved
 * parameters, language, expiry) and its life cycle (ticket used -> session -> finished). The ticket and the session
 * token are HMACs over these columns; no bearer secret is stored here.
 */
@Entity
@Table(name = "report_render", indexes = @Index(name = "idx_report_render_created", columnList = "created_at"))
@Getter
@Setter
public class ReportRender {

    /** Random 128-bit id, hex. */
    @Id
    @Column(name = "id", length = 32)
    private String id;

    @Column(name = "username", nullable = false, length = 255)
    private String username;

    /** The authorities of the request that asked for the PDF, comma separated (ROLE_...). */
    @Column(name = "authorities", nullable = false, length = 2000)
    private String authorities;

    @Column(name = "page_id", nullable = false)
    private Long pageId;

    @Column(name = "page_version", nullable = false)
    private Integer pageVersion;

    /** {"parameters": {...}, "values": {...}} as resolved when the ticket was issued. */
    @Column(name = "params_json", nullable = false, columnDefinition = "TEXT")
    private String paramsJson;

    @Column(name = "params_sha256", nullable = false, length = 64)
    private String paramsSha256;

    @Column(name = "tenant_id")
    private Long tenantId;

    @Column(name = "language", nullable = false, length = 10)
    private String language;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "ticket_expires_at", nullable = false)
    private Instant ticketExpiresAt;

    @Column(name = "ticket_used_at")
    private Instant ticketUsedAt;

    @Column(name = "session_expires_at")
    private Instant sessionExpiresAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    /** What the print view reported: ready / error. */
    @Column(name = "client_state", length = 10)
    private String clientState;

    @Column(name = "client_message", length = 500)
    private String clientMessage;

    @Column(name = "client_pages")
    private Integer clientPages;
}
