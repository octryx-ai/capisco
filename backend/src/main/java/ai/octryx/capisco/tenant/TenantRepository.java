package ai.octryx.capisco.tenant;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface TenantRepository extends JpaRepository<Tenant, Long>, JpaSpecificationExecutor<Tenant> {

    // Find tenants by parent ID
    List<Tenant> findByParentId(Long parentId);

    // Check if a tenant with the given name exists
    boolean existsByName(String name);

    // Find tenant by name excluding a specific ID (for update validation)
    Optional<Tenant> findByNameAndIdNot(String name, Long id);

    /** Tenants carrying this data id. */
    List<Tenant> findByExternalKey(String externalKey);
}
