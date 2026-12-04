package ai.octryx.capisco.datamanagement.dataset.dto;

import ai.octryx.capisco.datamanagement.dataset.model.DatasetACL;

public class DatasetACLRequest {
    private Long groupId;
    private DatasetACL.AccessType accessType = DatasetACL.AccessType.READ;

    // Constructors
    public DatasetACLRequest() {}

    public DatasetACLRequest(Long groupId, DatasetACL.AccessType accessType) {
        this.groupId = groupId;
        this.accessType = accessType;
    }

    // Getters and Setters
    public Long getGroupId() { return groupId; }
    public void setGroupId(Long groupId) { this.groupId = groupId; }

    public DatasetACL.AccessType getAccessType() { return accessType; }
    public void setAccessType(DatasetACL.AccessType accessType) { this.accessType = accessType; }
}
