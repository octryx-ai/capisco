package ai.octryx.capisco.appbuilder.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * Note on a business object (order, ticket, customer ...).
 *
 * The reference is a freely chosen key pair (for example "Order Id" /
 * "A-1001"), so that notes can hang off arbitrary business objects -
 * independently of which source the page's data comes from.
 */
@Entity
@Table(name = "appbuilder_note",
       indexes = @Index(name = "idx_appbuilder_note_entity", columnList = "entity_key,entity_value"))
public class AppBuilderNote {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "entity_key", nullable = false, length = 100)
    private String entityKey;

    @Column(name = "entity_value", nullable = false, length = 400)
    private String entityValue;

    @Column(name = "text", nullable = false, length = 4000)
    private String text;

    @Column(name = "author", length = 100)
    private String author;

    // ISO text instead of the Jackson default (array of numbers) - the frontend displays it directly
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss")
    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "deleted", nullable = false)
    private boolean deleted = false;

    /**
     * The tenant the writer worked in (their own tenant) - what decides who else
     * may see it: a user whose visible tenants include it. {@code null} for
     * older entries or entries written by somebody without a tenant (an
     * administrator); those stay with whoever reaches every tenant.
     */
    @Column(name = "tenant_id")
    private Long tenantId;

    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getEntityKey() { return entityKey; }
    public void setEntityKey(String entityKey) { this.entityKey = entityKey; }
    public String getEntityValue() { return entityValue; }
    public void setEntityValue(String entityValue) { this.entityValue = entityValue; }
    public String getText() { return text; }
    public void setText(String text) { this.text = text; }
    public String getAuthor() { return author; }
    public void setAuthor(String author) { this.author = author; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public boolean isDeleted() { return deleted; }
    public void setDeleted(boolean deleted) { this.deleted = deleted; }
}
