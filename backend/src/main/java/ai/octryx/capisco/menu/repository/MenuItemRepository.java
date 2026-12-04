package ai.octryx.capisco.menu.repository;

import ai.octryx.capisco.menu.model.MenuItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Set;

@Repository
public interface MenuItemRepository extends JpaRepository<MenuItem, Long> {
    
    // Find top-level menu items (parentId is null) ordered by position
    List<MenuItem> findByParentIdIsNullOrderByPositionAsc();
    
    // Find menu items by parentId ordered by position
    List<MenuItem> findByParentIdOrderByPositionAsc(Long parentId);
    
    // Find menu items by type
    List<MenuItem> findByTypeOrderByPositionAsc(String type);
    
    // Find menu items by type and parentId
    List<MenuItem> findByTypeAndParentIdOrderByPositionAsc(String type, Long parentId);
    
    // Find visible menu items
    List<MenuItem> findByVisibleIsTrueOrderByPositionAsc();
    
    // Find menu items that require specific role
    @Query("SELECT DISTINCT m FROM MenuItem m JOIN m.roles r WHERE r = :role")
    List<MenuItem> findByRequiredRole(String role);
    
    // Find menu items that a user with the given roles can access
    @Query("SELECT DISTINCT m FROM MenuItem m LEFT JOIN m.roles r WHERE r IN :roles OR m.roles IS EMPTY OR SIZE(m.roles) = 0")
    List<MenuItem> findAccessibleByRoles(Set<String> roles);
    
    // Find max position by parentId (for ordering)
    @Query("SELECT COALESCE(MAX(m.position), 0) FROM MenuItem m WHERE m.parentId = :parentId")
    Integer findMaxPositionByParentId(@Param("parentId") Long parentId);
    
    // Find max position for top-level items
    @Query("SELECT COALESCE(MAX(m.position), 0) FROM MenuItem m WHERE m.parentId IS NULL")
    Integer findMaxPositionForTopLevel();
    
    // Find siblings of a menu item (items with the same parent)
    // This is useful for reordering operations
    @Query("SELECT m FROM MenuItem m WHERE " +
           "(m.parentId = :parentId OR (m.parentId IS NULL AND :parentId IS NULL)) " +
           "ORDER BY m.position ASC")
    List<MenuItem> findSiblings(@Param("parentId") Long parentId);
    
    // New: Update positions of menu items based on their relative order
    // This helps maintain clean, integer-based positions
    @Modifying
    @Query("UPDATE MenuItem m SET m.position = :newPosition WHERE m.id = :id")
    int updateItemPosition(@Param("id") Long id, @Param("newPosition") Integer newPosition);
    
    // New: Shift positions of items within a range to make room for a moved item
    @Modifying
    @Query("UPDATE MenuItem m SET m.position = m.position + :offset " +
           "WHERE m.parentId = :parentId AND m.position >= :startPosition AND m.position <= :endPosition AND m.id <> :excludeId")
    int shiftPositionsInRange(
            @Param("parentId") Long parentId,
            @Param("startPosition") Integer startPosition,
            @Param("endPosition") Integer endPosition,
            @Param("offset") Integer offset,
            @Param("excludeId") Long excludeId);
}