package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;
import org.hibernate.annotations.BatchSize;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.List;

@Entity
@Table(name = "mapping_items")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class MappingItem {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "mapping_list_id", nullable = false)
    @JsonIgnore
    private MappingList mappingList;
    
    @Column(name = "source_value")
    private String sourceValue;
    
    /**
     * BatchSize avoids one statement per entry when loading lists. A JOIN FETCH fails here because of the second
     * collection.
     */
    @ElementCollection
    @BatchSize(size = 500)
    @CollectionTable(name = "mapping_item_source_values", 
                    joinColumns = @JoinColumn(name = "mapping_item_id"))
    @Column(name = "source_value")
    private List<String> sourceValues;
    
    @Column(name = "display_value", nullable = false)
    private String displayValue;
    
    @Column(name = "text_value")
    private String textValue;
    
    @Column(name = "custom_renderer")
    private String customRenderer; // 'badge', 'icon', 'flag', etc.
    
    @Column(name = "custom_style", length = 2000)
    private String customStyle; // JSON string for styling
    
    @Column(name = "icon_name")
    private String iconName;
    
    @Column(name = "icon_color")
    private String iconColor;
    
    @Column(name = "background_color")
    private String backgroundColor;
    
    @Column(name = "text_color")
    private String textColor;
    
    @Column(name = "icon_display_mode")
    private String iconDisplayMode; // 'icon', 'icon-text'
    
    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;
    
    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;
}