package ai.octryx.capisco.listmanager.repository;

import ai.octryx.capisco.listmanager.model.ColumnDefinition;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ColumnDefinitionRepository extends JpaRepository<ColumnDefinition, Long> {

    List<ColumnDefinition> findByListDefinitionIdOrderByDisplayOrderAsc(Long listDefinitionId);

    List<ColumnDefinition> findByListDefinitionIdAndIsSearchableTrue(Long listDefinitionId);

    boolean existsByListDefinitionIdAndColumnName(Long listDefinitionId, String columnName);

    Optional<ColumnDefinition> findByIdAndListDefinitionId(Long id, Long listDefinitionId);

    @Query("SELECT MAX(cd.displayOrder) FROM ColumnDefinition cd WHERE cd.listDefinition.id = :listDefinitionId")
    Optional<Integer> findMaxDisplayOrderByListDefinitionId(@Param("listDefinitionId") Long listDefinitionId);

    void deleteByListDefinitionId(Long listDefinitionId);

    /** How many columns a list has - asked once per row of a listing. */
    long countByListDefinitionId(Long listDefinitionId);
}
