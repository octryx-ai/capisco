package ai.octryx.capisco.listmanager.repository;

import ai.octryx.capisco.listmanager.model.ListDefinition;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ListDefinitionRepository extends JpaRepository<ListDefinition, Long> {

    List<ListDefinition> findByTenantIdAndStatus(Long tenantId, ListDefinition.ListStatus status);

    Page<ListDefinition> findByTenantIdAndStatusOrderByNameAsc(Long tenantId, ListDefinition.ListStatus status, Pageable pageable);

    /**
     * The lists a tenant may see: owned by it or released to it through an availability. The tenant tree plays
     * no part, so a list is never visible to a tenant it was not released to.
     */
    @Query("SELECT DISTINCT ld FROM ListDefinition ld " +
           "WHERE (:tenantId IS NULL OR ld.tenant.id = :tenantId OR " +
           "       EXISTS (SELECT 1 FROM ListAvailability a " +
           "                WHERE a.listDefinition.id = ld.id AND a.tenant.id = :tenantId)) AND " +
           "(LOWER(ld.name) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           " LOWER(ld.description) LIKE LOWER(CONCAT('%', :searchTerm, '%'))) AND " +
           "ld.status = 'ACTIVE' " +
           "ORDER BY ld.name ASC")
    Page<ListDefinition> findByTenantIdAndSearch(@Param("tenantId") Long tenantId, 
                                                @Param("searchTerm") String searchTerm, 
                                                Pageable pageable);

    /** The same rule without the search term - see {@link #findByTenantIdAndSearch}. */
    @Query("SELECT DISTINCT ld FROM ListDefinition ld " +
           "WHERE (:tenantId IS NULL OR ld.tenant.id = :tenantId OR " +
           "       EXISTS (SELECT 1 FROM ListAvailability a " +
           "                WHERE a.listDefinition.id = ld.id AND a.tenant.id = :tenantId)) AND " +
           "ld.status = :status " +
           "ORDER BY ld.name ASC")
    Page<ListDefinition> findAvailableByTenantIdAndStatus(@Param("tenantId") Long tenantId, 
                                                         @Param("status") ListDefinition.ListStatus status, 
                                                         Pageable pageable);

    /**
     * Whether this tenant may use this list at all - the tenant, not a person. This is the question the real-time
     * evaluation asks.
     */
    @Query("SELECT CASE WHEN count(ld) > 0 THEN true ELSE false END FROM ListDefinition ld " +
           "WHERE ld.id = :id AND (ld.tenant.id = :tenantId OR " +
           "      EXISTS (SELECT 1 FROM ListAvailability a " +
           "               WHERE a.listDefinition.id = ld.id AND a.tenant.id = :tenantId))")
    boolean isAvailableTo(@Param("id") Long id, @Param("tenantId") Long tenantId);

    /** Whether the person asking may use this list. Narrower than the tenant question and deliberately so. */
    @Query("SELECT CASE WHEN count(ld) > 0 THEN true ELSE false END FROM ListDefinition ld " +
           "WHERE ld.id = :id AND (ld.tenant.id = :tenantId OR " +
           "      EXISTS (SELECT 1 FROM ListAvailability a " +
           "               WHERE a.listDefinition.id = ld.id AND a.tenant.id = :tenantId " +
           "                 AND (:allGroups = true OR a.group IS NULL " +
           "                      OR a.group.id IN :groupIds)))")
    boolean isUsableBy(@Param("id") Long id, @Param("tenantId") Long tenantId,
                       @Param("groupIds") List<Long> groupIds,
                       @Param("allGroups") boolean allGroups);

    /**
     * The lists the person asking may see - releases narrowed by their groups. Same rule as {@link #isUsableBy}, for
     * the screens that list rather than ask about one.
     */
    @Query("SELECT DISTINCT ld FROM ListDefinition ld " +
           "WHERE (:tenantId IS NULL OR ld.tenant.id = :tenantId OR " +
           "       EXISTS (SELECT 1 FROM ListAvailability a " +
           "                WHERE a.listDefinition.id = ld.id AND a.tenant.id = :tenantId " +
           "                  AND (:allGroups = true OR a.group IS NULL " +
           "                       OR a.group.id IN :groupIds))) AND " +
           "ld.status = :status " +
           "ORDER BY ld.name ASC")
    Page<ListDefinition> findUsableByStatus(@Param("tenantId") Long tenantId,
                                            @Param("groupIds") List<Long> groupIds,
                                            @Param("allGroups") boolean allGroups,
                                            @Param("status") ListDefinition.ListStatus status,
                                            Pageable pageable);

    /** The same, with a search term - see {@link #findUsableByStatus}. */
    @Query("SELECT DISTINCT ld FROM ListDefinition ld " +
           "WHERE (:tenantId IS NULL OR ld.tenant.id = :tenantId OR " +
           "       EXISTS (SELECT 1 FROM ListAvailability a " +
           "                WHERE a.listDefinition.id = ld.id AND a.tenant.id = :tenantId " +
           "                  AND (:allGroups = true OR a.group IS NULL " +
           "                       OR a.group.id IN :groupIds))) AND " +
           "(LOWER(ld.name) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           " LOWER(ld.description) LIKE LOWER(CONCAT('%', :searchTerm, '%'))) AND " +
           "ld.status = 'ACTIVE' " +
           "ORDER BY ld.name ASC")
    Page<ListDefinition> findUsableBySearch(@Param("tenantId") Long tenantId,
                                             @Param("groupIds") List<Long> groupIds,
                                             @Param("allGroups") boolean allGroups,
                                             @Param("searchTerm") String searchTerm,
                                             Pageable pageable);

    boolean existsByNameAndTenantId(String name, Long tenantId);

    Optional<ListDefinition> findByIdAndTenantId(Long id, Long tenantId);

    @Query("SELECT ld FROM ListDefinition ld LEFT JOIN FETCH ld.columnDefinitions cd " +
           "WHERE ld.id = :id AND ld.tenant.id = :tenantId ORDER BY cd.displayOrder ASC")
    Optional<ListDefinition> findByIdAndTenantIdWithColumns(@Param("id") Long id, @Param("tenantId") Long tenantId);
    
    // Admin methods - for showing all tenants
    Page<ListDefinition> findByNameContainingIgnoreCaseOrderByNameAsc(String name, Pageable pageable);
    
    Page<ListDefinition> findByStatusOrderByNameAsc(ListDefinition.ListStatus status, Pageable pageable);

    // Find by name and tenant for matching service
    Optional<ListDefinition> findByNameAndTenantIdAndStatus(String name, Long tenantId, ListDefinition.ListStatus status);

    /** A definition by its unique identifier (e.g. "sales.regions"). */
    Optional<ListDefinition> findByUniqueIdentifier(String uniqueIdentifier);
}
