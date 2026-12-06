package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.MappingList;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MappingListRepository extends JpaRepository<MappingList, Long> {
    
    // Entries are fetched with the list, their sourceValues are not: Hibernate cannot fetch two bags at once.
    // MappingListService loads them in its read transaction.
    @EntityGraph(attributePaths = "items", type = EntityGraph.EntityGraphType.LOAD)
    List<MappingList> findByIsActiveTrueOrderByNameAsc();

    @EntityGraph(attributePaths = "items", type = EntityGraph.EntityGraphType.LOAD)
    List<MappingList> findByTypeAndIsActiveTrueOrderByNameAsc(String type);

    @EntityGraph(attributePaths = "items", type = EntityGraph.EntityGraphType.LOAD)
    /** Names are unique per owner only; the oldest list wins where no workspace decides. */
    Optional<MappingList> findFirstByNameAndIsActiveTrueOrderByIdAsc(String name);

    Optional<MappingList> findFirstByNameAndIsActiveTrueAndWorkspaceIdOrderByIdAsc(String name, Long workspaceId);

    Optional<MappingList> findFirstByNameAndIsActiveTrueAndWorkspaceIdIsNullOrderByIdAsc(String name);
    
    @Query("SELECT ml FROM MappingList ml LEFT JOIN FETCH ml.items WHERE ml.id = :id AND ml.isActive = true")
    Optional<MappingList> findByIdWithItems(@Param("id") Long id);
    
    @Query("SELECT ml FROM MappingList ml LEFT JOIN FETCH ml.items WHERE ml.isActive = true ORDER BY ml.name ASC")
    List<MappingList> findAllWithItems();
    
    boolean existsByNameAndIsActiveTrue(String name);
}