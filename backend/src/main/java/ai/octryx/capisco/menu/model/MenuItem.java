package ai.octryx.capisco.menu.model;

import jakarta.persistence.*;
import org.hibernate.annotations.BatchSize;
import java.util.HashSet;
import java.util.Set;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "menu_items")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MenuItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;
    
    // Translation key for i18n
    private String translationKey;

    private String path;
    private String icon;
    
    @Column(nullable = false)
    private Integer position;

    @Column(name = "parent_id")
    private Long parentId;

    /**
     * EAGER does not mean "in one statement": Hibernate fetches this collection
     * separately per entry, so n menu items cost n statements for
     * /api/menu. With BatchSize it is one.
     */
    @ElementCollection(fetch = FetchType.EAGER)
    @BatchSize(size = 200)
    @CollectionTable(name = "menu_item_roles", joinColumns = @JoinColumn(name = "menu_item_id"))
    @Column(name = "role")
    @Builder.Default
    private Set<String> roles = new HashSet<>();

    // Flag to identify if this is an external link
    @Builder.Default
    private Boolean external = false;
    
    // Flag to identify if this menu is visible in the sidebar
    @Builder.Default
    private Boolean visible = true;
    
    // Type of menu item (section or item)
    @Column(nullable = false)
    private String type;
    
    // Field for component path if not using direct routing
    private String component;

    // Assignment to an application: null = global menu (admin/system);
    // set = section or entry belongs to the menu of exactly this application.
    @Column(name = "application_id")
    private Long applicationId;

    /** Stages this object exists on (stage.StageService), comma separated; empty = everywhere. */
    @Column(name = "stages", length = 100)
    private String stages;

    /** Stable identifier across environments, assigned once and carried unchanged through export and import. */
    @Column(name = "uuid", length = 36, unique = true)
    private String uuid;

    @PrePersist
    public void assignIdentifier() {
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }
    }

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        this.uuid = uuid;
    }
}
