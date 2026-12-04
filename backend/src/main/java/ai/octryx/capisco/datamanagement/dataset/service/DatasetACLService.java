package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.dto.DatasetACLDto;
import ai.octryx.capisco.datamanagement.dataset.dto.DatasetACLRequest;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetACL;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetACLRepository;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
public class DatasetACLService {

    @Autowired
    private DatasetACLRepository datasetACLRepository;

    @Autowired
    private DatasetRepository datasetRepository;

    @Autowired
    private GroupRepository groupRepository;

    @Transactional(readOnly = true)
    public List<DatasetACLDto> getDatasetACL(Long datasetId) {
        return datasetACLRepository.findByDatasetId(datasetId)
                .stream()
                .map(DatasetACLDto::new)
                .collect(Collectors.toList());
    }

    @Transactional
    public DatasetACLDto addDatasetACL(Long datasetId, DatasetACLRequest request) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found: " + datasetId));
        
        Group group = groupRepository.findById(request.getGroupId())
                .orElseThrow(() -> new IllegalArgumentException("Group not found: " + request.getGroupId()));

        // Check if ACL already exists
        DatasetACL existingACL = datasetACLRepository.findByDatasetIdAndGroupId(datasetId, request.getGroupId());
        if (existingACL != null) {
            throw new IllegalArgumentException("ACL already exists for this dataset and group");
        }

        DatasetACL acl = new DatasetACL(dataset, group, request.getAccessType());
        DatasetACL savedACL = datasetACLRepository.save(acl);
        
        return new DatasetACLDto(savedACL);
    }

    @Transactional
    public DatasetACLDto updateDatasetACL(Long aclId, DatasetACLRequest request) {
        DatasetACL acl = datasetACLRepository.findById(aclId)
                .orElseThrow(() -> new IllegalArgumentException("ACL not found: " + aclId));

        acl.setAccessType(request.getAccessType());
        DatasetACL savedACL = datasetACLRepository.save(acl);
        
        return new DatasetACLDto(savedACL);
    }

    @Transactional
    public void removeDatasetACL(Long aclId) {
        if (!datasetACLRepository.existsById(aclId)) {
            throw new IllegalArgumentException("ACL not found: " + aclId);
        }
        datasetACLRepository.deleteById(aclId);
    }

    @Transactional
    public void removeDatasetACLByDatasetAndGroup(Long datasetId, Long groupId) {
        datasetACLRepository.deleteByDatasetIdAndGroupId(datasetId, groupId);
    }
}
