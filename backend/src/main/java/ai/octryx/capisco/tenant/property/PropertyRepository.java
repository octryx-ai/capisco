package ai.octryx.capisco.tenant.property;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PropertyRepository extends JpaRepository<Property, Long> {

    // Find all properties ordered by displayOrder
    List<Property> findAllByOrderByDisplayOrderAsc();

    // Find the maximum display order
    @Query("SELECT MAX(p.displayOrder) FROM Property p")
    Optional<Integer> findMaxDisplayOrder();

    // Check if a property with the given name exists
    boolean existsByName(String name);

    boolean existsByKey(String key);

    Optional<Property> findByKey(String key);

    /** Whether any tenant holds a value for this property - a cardinality change would reread it. */
    @org.springframework.data.jpa.repository.Query(value =
            "SELECT COUNT(*) > 0 FROM tenant_property_values WHERE property_id = :id",
            nativeQuery = true)
    boolean hasValues(@org.springframework.data.repository.query.Param("id") Long id);

    /** Removes the values of a property that is being deleted. */
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query(value =
            "DELETE FROM tenant_property_values WHERE property_id = :id", nativeQuery = true)
    int deleteValues(@org.springframework.data.repository.query.Param("id") Long id);

    // Find property by name excluding a specific ID (for update validation)
    Optional<Property> findByNameAndIdNot(String name, Long id);
}
