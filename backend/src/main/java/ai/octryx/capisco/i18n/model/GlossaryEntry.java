package ai.octryx.capisco.i18n.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/**
 * A domain term and how it is written in one language ("invoice" -> "facture"). The machine translator gets the glossary
 * of the target language with every request, so that a term reads the same on every page and in every language.
 */
@Entity
@Table(name = "translation_glossary", uniqueConstraints = @UniqueConstraint(columnNames = {"term", "language_code"}))
public class GlossaryEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** The English term. */
    @Column(name = "term", nullable = false, length = 200)
    private String term;

    @Column(name = "language_code", nullable = false, length = 10)
    private String languageCode;

    @Column(name = "translation", nullable = false, length = 200)
    private String translation;

    @Column(name = "note", length = 500)
    private String note;

    public GlossaryEntry() { }

    public GlossaryEntry(String term, String languageCode, String translation, String note) {
        this.term = term;
        this.languageCode = languageCode;
        this.translation = translation;
        this.note = note;
    }

    public Long getId() { return id; }
    public String getTerm() { return term; }
    public void setTerm(String term) { this.term = term; }
    public String getLanguageCode() { return languageCode; }
    public void setLanguageCode(String languageCode) { this.languageCode = languageCode; }
    public String getTranslation() { return translation; }
    public void setTranslation(String translation) { this.translation = translation; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}
