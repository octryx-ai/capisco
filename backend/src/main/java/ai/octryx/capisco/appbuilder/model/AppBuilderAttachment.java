package ai.octryx.capisco.appbuilder.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * File attachment on a business object referenced by a key pair. The content lives in the application database, never
 * in the source system.
 */
@Entity
@Table(name = "appbuilder_attachment",
       indexes = @Index(name = "idx_appbuilder_attachment_entity", columnList = "entity_key,entity_value"))
public class AppBuilderAttachment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "entity_key", nullable = false, length = 100)
    private String entityKey;

    @Column(name = "entity_value", nullable = false, length = 400)
    private String entityValue;

    @Column(name = "filename", nullable = false, length = 255)
    private String filename;

    @Column(name = "media_type", length = 150)
    private String mediaType;

    @Column(name = "size_bytes")
    private long sizeBytes;

    @Lob
    @Basic(fetch = FetchType.LAZY)
    @Column(name = "content")
    private byte[] content;

    @Column(name = "uploaded_by", length = 100)
    private String uploadedBy;

    // ISO text instead of the Jackson default array of numbers, shown as is by the frontend
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss")
    @Column(name = "uploaded_at")
    private LocalDateTime uploadedAt;

    @Column(name = "deleted", nullable = false)
    private boolean deleted = false;

    /** The writer's own tenant; {@code null} entries stay with whoever reaches every tenant. */
    @Column(name = "tenant_id")
    private Long tenantId;

    /** The page the file was attached on; reading it needs VIEW there. {@code null}: uploader and ADMIN only. */
    @Column(name = "page_id")
    private Long pageId;

    public Long getPageId() { return pageId; }
    public void setPageId(Long pageId) { this.pageId = pageId; }

    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getEntityKey() { return entityKey; }
    public void setEntityKey(String entityKey) { this.entityKey = entityKey; }
    public String getEntityValue() { return entityValue; }
    public void setEntityValue(String entityValue) { this.entityValue = entityValue; }
    public String getFilename() { return filename; }
    public void setFilename(String filename) { this.filename = filename; }
    public String getMediaType() { return mediaType; }
    public void setMediaType(String mediaType) { this.mediaType = mediaType; }
    public long getSizeBytes() { return sizeBytes; }
    public void setSizeBytes(long sizeBytes) { this.sizeBytes = sizeBytes; }
    public byte[] getContent() { return content; }
    public void setContent(byte[] content) { this.content = content; }
    public String getUploadedBy() { return uploadedBy; }
    public void setUploadedBy(String uploadedBy) { this.uploadedBy = uploadedBy; }
    public LocalDateTime getUploadedAt() { return uploadedAt; }
    public void setUploadedAt(LocalDateTime uploadedAt) { this.uploadedAt = uploadedAt; }
    public boolean isDeleted() { return deleted; }
    public void setDeleted(boolean deleted) { this.deleted = deleted; }
}
