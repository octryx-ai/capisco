package ai.octryx.capisco.i18n.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;

/**
 * A machine translation of dynamic content (texts that have no key: reports, notes). One row per source text and target
 * language, so a text is translated once and then served from here.
 */
@Entity
@Table(name = "content_translations", uniqueConstraints = @UniqueConstraint(columnNames = {"source_hash", "language_code"}))
public class ContentTranslation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "source_hash", nullable = false, length = 64)
    private String sourceHash;

    @Column(name = "language_code", nullable = false, length = 10)
    private String languageCode;

    @Column(name = "translated_text", nullable = false, columnDefinition = "TEXT")
    private String text;

    @Column(name = "model", length = 60)
    private String model;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public ContentTranslation() { }

    public ContentTranslation(String sourceHash, String languageCode, String text, String model) {
        this.sourceHash = sourceHash;
        this.languageCode = languageCode;
        this.text = text;
        this.model = model;
        this.createdAt = Instant.now();
    }

    public String getSourceHash() { return sourceHash; }
    public String getLanguageCode() { return languageCode; }
    public String getText() { return text; }
}
