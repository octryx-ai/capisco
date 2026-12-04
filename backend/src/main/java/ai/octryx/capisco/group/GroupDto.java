package ai.octryx.capisco.group;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

// Simple DTO for Group information in user management
@JsonIgnoreProperties(ignoreUnknown = true)
public class GroupDto {
    private Long id;
    private String name;
    private String description;
    private String rowLevelSecurity;

    // Constructor for creating from Group entity
    public GroupDto(Group group) {
        this.id = group.getId();
        this.name = group.getName();
        this.description = group.getDescription();
        this.rowLevelSecurity = group.getRowLevelSecurity();
    }

    // Default constructor
    public GroupDto() {}

    // Constructor for creating from ID only (used when receiving from frontend)
    public GroupDto(Long id) {
        this.id = id;
    }

    // Getters and Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    
    public String getRowLevelSecurity() { return rowLevelSecurity; }
    public void setRowLevelSecurity(String rowLevelSecurity) { this.rowLevelSecurity = rowLevelSecurity; }
}
