package ai.octryx.capisco.listmanager.repository;

import ai.octryx.capisco.listmanager.model.ListAvailability;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

/**
 * Who has a list, and who inside them may use it. Read far more often than written - every screen that offers lists
 * asks it - so the two questions it exists for are queries here rather than filters in Java: which lists a tenant
 * holds, and which of those a particular group is released to.
 */
@Repository
public interface ListAvailabilityRepository extends JpaRepository<ListAvailability, Long> {

    List<ListAvailability> findByListDefinitionId(Long listDefinitionId);

    void deleteByListDefinitionId(Long listDefinitionId);

    /** Every release of this list to this tenant - the tenant-wide row included. */
    List<ListAvailability> findByListDefinitionIdAndTenantId(Long listDefinitionId, Long tenantId);

    /**
     * Whether this tenant holds the list at all.
     *
     * <p>Deliberately ignores the group: a tenant that has the list has it, and
     * whether a particular person may use it is the next question, not this one.
     */
    boolean existsByListDefinitionIdAndTenantId(Long listDefinitionId, Long tenantId);

    /** The lists a tenant holds, either tenant-wide or through one of the groups the caller is in. */
    @Query("""
           SELECT DISTINCT a.listDefinition.id FROM ListAvailability a
            WHERE a.tenant.id = :tenantId
              AND (a.group IS NULL OR a.group.id IN :groupIds)
           """)
    List<Long> listIdsFor(@Param("tenantId") Long tenantId,
                          @Param("groupIds") List<Long> groupIds);

    /** What an import wrote, so a re-import may replace its own and nothing else. */
    List<ListAvailability> findByListDefinitionIdAndOrigin(Long listDefinitionId, String origin);
}
