package ai.octryx.capisco.appbuilder.dto;

import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class MappingItemDto {
    private Long id;
    private String sourceValue;
    private List<String> sourceValues;
    private String displayValue;
    private String textValue;
    private String customRenderer;
    private String customStyle;
    private String iconName;
    private String iconColor;
    private String backgroundColor;
    private String textColor;
    private String iconDisplayMode;
    private Integer sortOrder;
    private Boolean isActive;
}