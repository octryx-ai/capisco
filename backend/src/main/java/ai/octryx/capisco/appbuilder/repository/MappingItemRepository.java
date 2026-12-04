package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.MappingItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MappingItemRepository extends JpaRepository<MappingItem, Long> {
    
    List<MappingItem> findByMappingListIdAndIsActiveTrueOrderBySortOrderAsc(Long mappingListId);
    
    /** How many values a vocabulary holds - asked when two copies are compared. */
    long countByMappingListId(Long mappingListId);

    /**
     * The vocabulary value matching any spelling (primary code, alternates or display value), case-insensitive. A
     * country may arrive as 250, FR, FRA or "France".
     */
    @Query("""
           SELECT DISTINCT i FROM MappingItem i LEFT JOIN i.sourceValues sv
            WHERE i.mappingList.id = :listId
              AND i.isActive = true
              AND (lower(i.sourceValue) = :spelling
                   OR lower(sv) = :spelling
                   OR lower(i.displayValue) = :spelling)
           """)
    List<MappingItem> findByAnySpelling(@Param("listId") Long listId,
                                        @Param("spelling") String spelling);

    void deleteByMappingListId(Long mappingListId);
}