package ai.octryx.capisco.listmanager.repository;

import ai.octryx.capisco.listmanager.model.ListEntry;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface ListEntryRepository extends JpaRepository<ListEntry, Long> {

    /**
     * Every entry of a list, whichever tenant owns it. For the import, which replaces a list's entries as a whole: the
     * tenant-scoped reads above are the right ones for a screen, and the wrong one for a job that has to see all of it.
     */
    java.util.List<ListEntry> findByListDefinitionId(Long listDefinitionId);

    Page<ListEntry> findByListDefinitionIdAndTenantIdOrderByCreatedAtDesc(Long listDefinitionId, Long tenantId, Pageable pageable);

    Page<ListEntry> findByListDefinitionIdAndTenantIdAndStatusOrderByCreatedAtDesc(
            Long listDefinitionId, Long tenantId, ListEntry.EntryStatus status, Pageable pageable);

    @Query(
            "SELECT le FROM ListEntry le LEFT JOIN FETCH le.values ev LEFT JOIN FETCH"
                + " ev.columnDefinition WHERE le.listDefinition.id = :listDefinitionId AND"
                + " le.tenant.id = :tenantId ORDER BY le.createdAt DESC")
    Page<ListEntry> findByListDefinitionIdAndTenantIdWithValues(
            @Param("listDefinitionId") Long listDefinitionId,
            @Param("tenantId") Long tenantId,
            Pageable pageable);

    @Query(
            "SELECT le FROM ListEntry le LEFT JOIN FETCH le.values ev LEFT JOIN FETCH"
                + " ev.columnDefinition WHERE le.id = :id AND le.tenant.id = :tenantId")
    Optional<ListEntry> findByIdAndTenantIdWithValues(
            @Param("id") Long id, @Param("tenantId") Long tenantId);

    @Query(
            "SELECT le FROM ListEntry le JOIN le.values ev JOIN ev.columnDefinition cd WHERE"
                + " le.listDefinition.id = :listDefinitionId AND le.tenant.id = :tenantId AND"
                + " cd.isSearchable = true AND LOWER(ev.value) LIKE LOWER(CONCAT('%', :searchTerm,"
                + " '%'))")
    Page<ListEntry> findByListDefinitionIdAndTenantIdAndSearch(
            @Param("listDefinitionId") Long listDefinitionId,
            @Param("tenantId") Long tenantId,
            @Param("searchTerm") String searchTerm,
            Pageable pageable);

    @Query(
            "SELECT le FROM ListEntry le WHERE le.listDefinition.id = :listDefinitionId AND"
                + " le.tenant.id = :tenantId AND (le.fromDate IS NULL OR le.fromDate <="
                + " :currentDate) AND (le.toDate IS NULL OR le.toDate >= :currentDate)")
    List<ListEntry> findActiveEntriesForDate(
            @Param("listDefinitionId") Long listDefinitionId,
            @Param("tenantId") Long tenantId,
            @Param("currentDate") LocalDate currentDate);

    /**
     * The ids of the tenant's entries of a list with this status whose column {@code column} holds
     * exactly {@code value} - how the list entry workflow node finds the entry of a key (oldest
     * first).
     */
    @Query(
            "SELECT DISTINCT le.id FROM ListEntry le JOIN le.values ev WHERE le.listDefinition.id ="
                + " :listDefinitionId AND le.tenant.id = :tenantId AND le.status = :status AND"
                + " ev.columnDefinition.columnName = :column AND ev.value = :value ORDER BY le.id")
    List<Long> findIdsByColumnValue(
            @Param("listDefinitionId") Long listDefinitionId,
            @Param("tenantId") Long tenantId,
            @Param("status") ListEntry.EntryStatus status,
            @Param("column") String column,
            @Param("value") String value);

    long countByListDefinitionIdAndTenantId(Long listDefinitionId, Long tenantId);

    /**
     * How many entries each tenant holds in one list, in a single statement. The release screen shows a count beside
     * every tenant so nobody revokes a list holding many rows thinking it is empty.
     */
    @Query("SELECT le.tenant.id, count(le) FROM ListEntry le "
            + "WHERE le.listDefinition.id = :listDefinitionId GROUP BY le.tenant.id")
    java.util.List<Object[]> countByTenantFor(@Param("listDefinitionId") Long listDefinitionId);

    long countByListDefinitionIdAndTenantIdAndStatus(Long listDefinitionId, Long tenantId, ListEntry.EntryStatus status);
}