package ai.octryx.capisco.help;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * The text of a help page in one language, twice: the draft the editor works on, and what readers see since the last
 * "publish". The JSON is the editor's own document (TipTap) and only goes back into the editor.
 */
@Entity
@Table(name = "help_page_content",
        uniqueConstraints = @UniqueConstraint(name = "uq_help_page_content", columnNames = {"page_id", "language_code"}))
@Getter
@Setter
public class HelpPageContent {

    public static final int MAX_TITLE = 160;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "page_id", nullable = false)
    private Long pageId;

    @Column(name = "language_code", nullable = false, length = 10)
    private String languageCode;

    @Column(name = "title", nullable = false, length = MAX_TITLE)
    private String title;

    @Column(name = "draft_json", columnDefinition = "text")
    private String draftJson;

    @Column(name = "draft_html", columnDefinition = "text")
    private String draftHtml;

    /** When the draft last changed - tells whether a translation is behind the default language. */
    @Column(name = "draft_changed_at")
    private Instant draftChangedAt;

    @Column(name = "published_title", length = MAX_TITLE)
    private String publishedTitle;

    @Column(name = "published_json", columnDefinition = "text")
    private String publishedJson;

    @Column(name = "published_html", columnDefinition = "text")
    private String publishedHtml;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "published_by", length = 255)
    private String publishedBy;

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

    public boolean hasDraft() {
        return draftHtml != null && !draftHtml.isBlank();
    }

    public boolean isPublished() {
        return publishedHtml != null;
    }

    /** The title readers see: the published one (falls back to the draft title for safety). */
    public String readerTitle() {
        return publishedTitle != null ? publishedTitle : title;
    }

    @PrePersist
    void beforeInsert() {
        if (createdAt == null) createdAt = Instant.now();
    }
}
