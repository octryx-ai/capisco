package ai.octryx.capisco.appbuilder.dto;

import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class MappingListDto {
    private Long id;
    private String name;
    private String description;
    private String type;
    private List<MappingItemDto> items;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String createdBy;
    private String updatedBy;
    private Boolean isActive;
    private Boolean isSystem;
    /** Owning workspace (null = Global); on create only a wish the server checks. */
    private Long workspaceId;
    /** On create: make the list Global (administrators only). */
    private Boolean global;
    private List<Long> assignedWorkspaceIds = new java.util.ArrayList<>();
}