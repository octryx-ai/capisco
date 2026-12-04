package ai.octryx.capisco.datamanagement.dataset.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetACL;
import ai.octryx.capisco.group.GroupDto;

@JsonIgnoreProperties(ignoreUnknown = true)
public class DatasetACLDto {
    private Long id;
    private Long datasetId;
    private GroupDto group;
    private DatasetACL.AccessType accessType;

    // Constructor from entity
    public DatasetACLDto(DatasetACL acl) {
        this.id = acl.getId();
        this.datasetId = acl.getDataset().getId();
        this.group = new GroupDto(acl.getGroup());
        this.accessType = acl.getAccessType();
    }

    // Default constructor
    public DatasetACLDto() {}

    // Getters and Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getDatasetId() { return datasetId; }
    public void setDatasetId(Long datasetId) { this.datasetId = datasetId; }

    public GroupDto getGroup() { return group; }
    public void setGroup(GroupDto group) { this.group = group; }

    public DatasetACL.AccessType getAccessType() { return accessType; }
    public void setAccessType(DatasetACL.AccessType accessType) { this.accessType = accessType; }
}
