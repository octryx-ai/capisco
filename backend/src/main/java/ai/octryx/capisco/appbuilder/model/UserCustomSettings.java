package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.time.LocalDateTime;

@Entity
@Table(name = "user_custom_settings", 
       uniqueConstraints = @UniqueConstraint(
           columnNames = {"user_id", "page_id", "component_id", "setting_type", "setting_name"}
       ))
public class UserCustomSettings {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    
    @Column(name = "user_id", nullable = false)
    private String userId;
    
    @Column(name = "page_id", nullable = false)
    private Long pageId;
    
    @Column(name = "component_id", nullable = false)
    private String componentId;
    
    @Column(name = "setting_type", nullable = false)
    private String settingType;
    
    @Column(name = "setting_name")
    private String settingName;
    
    @Column(name = "setting_value", columnDefinition = "TEXT")
    private String settingValue;
    
    @Column(name = "is_default")
    private Boolean isDefault = false;
    
    @Column(name = "created_at")
    private LocalDateTime createdAt;
    
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // Foreign Key relationship to AppBuilderPage
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "page_id", insertable = false, updatable = false)
    @JsonIgnore
    private AppBuilderPage page;
    
    // Constructors
    public UserCustomSettings() {}
    
    public UserCustomSettings(String userId, Long pageId, String componentId, 
                             String settingType, String settingName, String settingValue) {
        this.userId = userId;
        this.pageId = pageId;
        this.componentId = componentId;
        this.settingType = settingType;
        this.settingName = settingName;
        this.settingValue = settingValue;
        this.isDefault = false;
        this.createdAt = LocalDateTime.now();
        this.updatedAt = LocalDateTime.now();
    }
    
    // Lifecycle callbacks
    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
        if (isDefault == null) {
            isDefault = false;
        }
    }
    
    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
    
    // Getters and Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    
    public Long getPageId() { return pageId; }
    public void setPageId(Long pageId) { this.pageId = pageId; }
    
    public String getComponentId() { return componentId; }
    public void setComponentId(String componentId) { this.componentId = componentId; }
    
    public String getSettingType() { return settingType; }
    public void setSettingType(String settingType) { this.settingType = settingType; }
    
    public String getSettingName() { return settingName; }
    public void setSettingName(String settingName) { this.settingName = settingName; }
    
    public String getSettingValue() { return settingValue; }
    public void setSettingValue(String settingValue) { this.settingValue = settingValue; }
    
    public Boolean getIsDefault() { return isDefault; }
    public void setIsDefault(Boolean isDefault) { this.isDefault = isDefault; }
    
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    
    public AppBuilderPage getPage() { return page; }
    public void setPage(AppBuilderPage page) { this.page = page; }

    // Sharing and tenant
    @Column(name = "tenant_id")
    private Long tenantId;

    @Column(name = "shared")
    private Boolean shared = false;

    @Column(name = "shared_access")
    private String sharedAccess = "VIEW"; // VIEW or WRITE

    @Column(name = "shared_tenants", columnDefinition = "TEXT")
    private String sharedTenants; // JSON array of tenant IDs for multi-tenant sharing

    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }
    public Boolean getShared() { return shared; }
    public void setShared(Boolean shared) { this.shared = shared; }
    public String getSharedAccess() { return sharedAccess; }
    public void setSharedAccess(String sharedAccess) { this.sharedAccess = sharedAccess; }
    public String getSharedTenants() { return sharedTenants; }
    public void setSharedTenants(String sharedTenants) { this.sharedTenants = sharedTenants; }

    // Utility methods
    public String getSettingKey() {
        return String.format("%s_%s_%s_%s_%s", userId, pageId, componentId, settingType, settingName);
    }
    
    @Override
    public String toString() {
        return String.format("UserCustomSettings{id=%d, userId='%s', pageId=%d, componentId='%s', settingType='%s', settingName='%s', isDefault=%s}", 
                           id, userId, pageId, componentId, settingType, settingName, isDefault);
    }
}
