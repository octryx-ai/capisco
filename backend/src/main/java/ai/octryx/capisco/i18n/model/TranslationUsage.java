package ai.octryx.capisco.i18n.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/**
 * Where a registered text is used: a page (and the component and setting in it), a mapping list, a table column.
 * Shown as "used in" in the language management; replaced as a whole when the owner (page, list) is saved again.
 */
@Entity
@Table(name = "translation_usages",
        uniqueConstraints = @UniqueConstraint(columnNames = {"translation_key", "owner_type", "owner_id", "location"}),
        indexes = {@Index(name = "idx_translation_usages_owner", columnList = "owner_type, owner_id"),
                   @Index(name = "idx_translation_usages_key", columnList = "translation_key")})
public class TranslationUsage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "translation_key", nullable = false)
    private String translationKey;

    /** page, list, field (a column/field name shown without a title). */
    @Column(name = "owner_type", nullable = false, length = 20)
    private String ownerType;

    @Column(name = "owner_id", nullable = false, length = 80)
    private String ownerId;

    /** Readable name of the owner (page or list name) at registration time. */
    @Column(name = "owner_name", length = 200)
    private String ownerName;

    /** Component and setting inside the owner, e.g. "ticket-details.fields.headline". */
    @Column(name = "location", nullable = false, length = 300)
    private String location;

    public TranslationUsage() { }

    public TranslationUsage(String translationKey, String ownerType, String ownerId, String ownerName, String location) {
        this.translationKey = translationKey;
        this.ownerType = ownerType;
        this.ownerId = ownerId;
        this.ownerName = ownerName;
        this.location = location;
    }

    public Long getId() { return id; }
    public String getTranslationKey() { return translationKey; }
    public String getOwnerType() { return ownerType; }
    public String getOwnerId() { return ownerId; }
    public String getOwnerName() { return ownerName; }
    public String getLocation() { return location; }
}
