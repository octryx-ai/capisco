package ai.octryx.capisco.listmanager.repository;

import ai.octryx.capisco.listmanager.model.EntryValue;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface EntryValueRepository extends JpaRepository<EntryValue, Long> {

    List<EntryValue> findByEntryId(Long entryId);

    List<EntryValue> findByColumnDefinitionId(Long columnDefinitionId);

    Optional<EntryValue> findByEntryIdAndColumnDefinitionId(Long entryId, Long columnDefinitionId);

    @Query("SELECT ev FROM EntryValue ev JOIN ev.columnDefinition cd " +
           "WHERE ev.entry.id = :entryId ORDER BY cd.displayOrder ASC")
    List<EntryValue> findByEntryIdOrderByDisplayOrder(@Param("entryId") Long entryId);

    void deleteByEntryId(Long entryId);

    void deleteByColumnDefinitionId(Long columnDefinitionId);

    @Query("SELECT DISTINCT ev.value FROM EntryValue ev " +
           "WHERE ev.columnDefinition.id = :columnDefinitionId AND ev.value IS NOT NULL " +
           "ORDER BY ev.value")
    List<String> findDistinctValuesByColumnDefinitionId(@Param("columnDefinitionId") Long columnDefinitionId);
}