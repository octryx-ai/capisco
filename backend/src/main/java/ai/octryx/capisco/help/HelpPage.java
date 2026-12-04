package ai.octryx.capisco.help;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * A documentation page. Its text lives in {@link HelpPageContent} (one row per
 * language), what it explains in {@link HelpPageAssignment}.
 */
@Entity
@Table(name = "help_page")
@Getter
@Setter
public class HelpPage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "uuid", nullable = false, unique = true, length = 36)
    private String uuid;

    /** Readable address, /help/&lt;slug&gt;. */
    @Column(name = "slug", nullable = false, unique = true, length = 80)
    private String slug;

    /** The general help, shown when nothing more specific fits. At most one page has it. */
    @Column(name = "is_default", nullable = false)
    private boolean defaultPage;

    /** The page revision that was published last; null = never published. */
    @Column(name = "published_revision")
    private Long publishedRevision;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "created_by", length = 255)
    private String createdBy;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by", length = 255)
    private String updatedBy;

    @Column(name = "revision", nullable = false)
    private long revision;

    @PrePersist
    void beforeInsert() {
        if (uuid == null) uuid = UUID.randomUUID().toString();
        if (createdAt == null) createdAt = Instant.now();
    }
}
