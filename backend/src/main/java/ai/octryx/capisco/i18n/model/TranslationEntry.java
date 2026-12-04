package ai.octryx.capisco.i18n.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Entity representing a translation entry in the database.
 * Each entry has a language code, translation key, and translated value.
 */
@Entity
@Table(name = "translation_entries", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"language_code", "translation_key"})
})
public class TranslationEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "language_code", nullable = false, length = 10)
    private String languageCode;

    @Column(name = "translation_key", nullable = false)
    private String translationKey;

    @Column(name = "translation_value", nullable = false, columnDefinition = "TEXT")
    private String translationValue;

    @Column(name = "namespace", nullable = false, length = 50, columnDefinition = "VARCHAR(50) DEFAULT 'translation'")
    private String namespace;

    /**
     * Where the text comes from: {@link TranslationStatus#SOURCE} (the English source text),
     * {@link TranslationStatus#MACHINE} (translated by the machine translator, synchronised again when the source
     * changes) or {@link TranslationStatus#MANUAL} (written by a person - never overwritten by a synchronisation).
     * Null on rows from before the status existed; the start backfills it.
     */
    @Column(name = "status", length = 16)
    private String status;

    /**
     * sha256 of the English source text this translation was made from. A different hash of the current English
     * text means: the source changed after the translation, the entry is out of date.
     */
    @Column(name = "source_hash", length = 64)
    private String sourceHash;

    @Column(name = "updated_by", length = 120)
    private String updatedBy;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // Default constructor required by JPA
    public TranslationEntry() {
    }

    public TranslationEntry(String languageCode, String translationKey, String translationValue, String namespace) {
        this.languageCode = languageCode;
        this.translationKey = translationKey;
        this.translationValue = translationValue;
        this.namespace = namespace;
        this.createdAt = LocalDateTime.now();
    }

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    // Getters and Setters

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getLanguageCode() {
        return languageCode;
    }

    public void setLanguageCode(String languageCode) {
        this.languageCode = languageCode;
    }

    public String getTranslationKey() {
        return translationKey;
    }

    public void setTranslationKey(String translationKey) {
        this.translationKey = translationKey;
    }

    public String getTranslationValue() {
        return translationValue;
    }

    public void setTranslationValue(String translationValue) {
        this.translationValue = translationValue;
    }

    public String getNamespace() {
        return namespace;
    }

    public void setNamespace(String namespace) {
        this.namespace = namespace;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getSourceHash() {
        return sourceHash;
    }

    public void setSourceHash(String sourceHash) {
        this.sourceHash = sourceHash;
    }

    public String getUpdatedBy() {
        return updatedBy;
    }

    public void setUpdatedBy(String updatedBy) {
        this.updatedBy = updatedBy;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}