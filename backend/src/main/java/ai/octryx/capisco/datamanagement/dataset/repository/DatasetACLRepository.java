package ai.octryx.capisco.datamanagement.dataset.repository;

import ai.octryx.capisco.datamanagement.dataset.model.DatasetACL;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DatasetACLRepository extends JpaRepository<DatasetACL, Long> {
    
    /** Scalar read guard: no detached Group/Dataset entities or DTO construction. */
    interface ReadAccess {
        Long getGroupId();
        DatasetACL.AccessType getAccessType();
    }

    @Query("SELECT acl.group.id AS groupId, acl.accessType AS accessType FROM DatasetACL acl WHERE acl.dataset.id = :datasetId")
    List<ReadAccess> findReadAccessByDatasetId(@Param("datasetId") Long datasetId);

    @Query("SELECT acl FROM DatasetACL acl WHERE acl.dataset.id = :datasetId")
    List<DatasetACL> findByDatasetId(@Param("datasetId") Long datasetId);
    
    @Query("SELECT acl FROM DatasetACL acl WHERE acl.group.id = :groupId")
    List<DatasetACL> findByGroupId(@Param("groupId") Long groupId);
    
    @Query("SELECT acl FROM DatasetACL acl WHERE acl.dataset.id = :datasetId AND acl.group.id = :groupId")
    DatasetACL findByDatasetIdAndGroupId(@Param("datasetId") Long datasetId, @Param("groupId") Long groupId);
    
    void deleteByDatasetIdAndGroupId(Long datasetId, Long groupId);
}
