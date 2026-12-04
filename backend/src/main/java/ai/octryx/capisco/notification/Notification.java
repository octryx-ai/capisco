package ai.octryx.capisco.notification;

import ai.octryx.capisco.tenant.Tenant;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/**
 * One notification for one person, so role membership is frozen, unread counts are indexed and read state is per person.
 * It deliberately holds no workflow context; the tenant is the recipient's own.
 */
@Entity
@Table(name = "notifications",
       indexes = @Index(name = "idx_notifications_inbox",
                        columnList = "recipient_username, read_at, created_at desc"))
public class Notification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "recipient_username", nullable = false, length = 50)
    private String recipientUsername;

    /**
     * The tenant of the recipient - the ASSIGNMENT (tenants.id), not the
     * marker varchar beside it on the user. Whoever has no assignment is in no
     * subtree and therefore never gets a row here, which is why this column is
     * NOT NULL: a fallback to a default tenant would put such a person into
     * everybody's scope at once.
     */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tenant_ref_id", nullable = false)
    private Tenant tenant;

    @Enumerated(EnumType.STRING)
    @Column(name = "category", nullable = false, length = 20)
    private NotificationCategory category;

    @Enumerated(EnumType.STRING)
    @Column(name = "severity", nullable = false, length = 20)
    private NotificationSeverity severity;

    @Column(name = "title", nullable = false)
    private String title;

    @Column(name = "text", columnDefinition = "TEXT")
    private String text;

    /** A relative path inside the application (see NotificationLink), longer than 255 because links carry filters. */
    @Column(name = "link", nullable = false, length = 512)
    private String link;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    /** null means unread. A column, so that the count is an index lookup. */
    @Column(name = "read_at")
    private LocalDateTime readAt;

    @Column(name = "source_type", length = 30)
    private String sourceType;

    @Column(name = "source_id")
    private String sourceId;

    /**
     * For notifications the platform writes: translation keys of title and text plus placeholder values, with title/text as English fallback.
     * Null for anything a workflow author wrote, which stays content as typed.
     */
    @Column(name = "title_key", length = 160)
    private String titleKey;

    @Column(name = "text_key", length = 160)
    private String textKey;

    /** JSON object of string values for the placeholders of title_key/text_key. */
    @Column(name = "text_params", columnDefinition = "TEXT")
    private String textParams;

    public Notification() {
    }

    public Notification(String recipientUsername, Tenant tenant, NotificationCategory category,
                        NotificationSeverity severity, String title, String text, String link,
                        String sourceType, String sourceId) {
        this.recipientUsername = recipientUsername;
        this.tenant = tenant;
        this.category = category;
        this.severity = severity;
        this.title = title;
        this.text = text;
        this.link = link;
        this.sourceType = sourceType;
        this.sourceId = sourceId;
        this.createdAt = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getRecipientUsername() {
        return recipientUsername;
    }

    public void setRecipientUsername(String recipientUsername) {
        this.recipientUsername = recipientUsername;
    }

    public Tenant getTenant() {
        return tenant;
    }

    public void setTenant(Tenant tenant) {
        this.tenant = tenant;
    }

    public NotificationCategory getCategory() {
        return category;
    }

    public void setCategory(NotificationCategory category) {
        this.category = category;
    }

    public NotificationSeverity getSeverity() {
        return severity;
    }

    public void setSeverity(NotificationSeverity severity) {
        this.severity = severity;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getText() {
        return text;
    }

    public void setText(String text) {
        this.text = text;
    }

    public String getLink() {
        return link;
    }

    public void setLink(String link) {
        this.link = link;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getReadAt() {
        return readAt;
    }

    public void setReadAt(LocalDateTime readAt) {
        this.readAt = readAt;
    }

    public String getSourceType() {
        return sourceType;
    }

    public void setSourceType(String sourceType) {
        this.sourceType = sourceType;
    }

    public String getSourceId() {
        return sourceId;
    }

    public void setSourceId(String sourceId) {
        this.sourceId = sourceId;
    }

    public String getTitleKey() {
        return titleKey;
    }

    public void setTitleKey(String titleKey) {
        this.titleKey = titleKey;
    }

    public String getTextKey() {
        return textKey;
    }

    public void setTextKey(String textKey) {
        this.textKey = textKey;
    }

    public String getTextParams() {
        return textParams;
    }

    public void setTextParams(String textParams) {
        this.textParams = textParams;
    }
}
