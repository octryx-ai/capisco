package ai.octryx.capisco.group;

import ai.octryx.capisco.tenant.Tenant; // Import Tenant
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface GroupRepository extends JpaRepository<Group, Long>, JpaSpecificationExecutor<Group> {

    // Find groups where the name contains the search term (case-insensitive)
    List<Group> findByNameContainingIgnoreCase(String name);

    // Check if a group with the given name exists (useful for validation)
    boolean existsByName(String name);

    // Check if a group with the given name exists, excluding a specific ID (for updates)
    Optional<Group> findByNameAndIdNot(String name, Long id);

    // Add methods from Vaadin example if needed
    List<Group> findByTenant(Tenant tenant);
    List<Group> findBySsoRole(String ssoRole);

    long countByRoleId(Long roleId);

    // Sign-in proxy (trusted headers): groups the proxy names, by name or by SSO role.
    List<Group> findByNameInIgnoreCase(java.util.Collection<String> names);

    List<Group> findBySsoRoleInIgnoreCase(java.util.Collection<String> ssoRoles);

    // Find groups by tenant ID directly
    List<Group> findByTenantId(Long tenantId);

    // Only the single group reads its members along (the list shows a count formula); built outside the transaction.
    // type = LOAD keeps unnamed eager fields eager; FETCH would make tenant and role lazy and break the JSON.
    @Override
    @EntityGraph(attributePaths = "users", type = EntityGraph.EntityGraphType.LOAD)
    Optional<Group> findById(Long id);
}
