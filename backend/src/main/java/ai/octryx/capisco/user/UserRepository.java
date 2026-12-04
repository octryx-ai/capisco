package ai.octryx.capisco.user;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email); // Find user by email

    // Kept lean: every record query uses it for the permission check.
    Optional<User> findByUsername(String username); // Optional: Find user by username

    // With groups and roles, only for responses built outside the transaction ("who am I", tenant tree).
    // Postgres may JIT-compile this needlessly; see 'options: -c jit=off' on the data source.
    @EntityGraph(attributePaths = {"groups", "roles"}, type = EntityGraph.EntityGraphType.LOAD)
    Optional<User> findWithGroupsByUsername(String username);

    // Bounded directory suggestions only. Eligibility is applied independently
    // for the actual source tenant and the registered human workflow roles.
    @org.springframework.data.jpa.repository.Query(
            "SELECT u.username FROM User u WHERE u.isActive=true AND LOWER(u.username) LIKE :prefix"
                + " ESCAPE '!' ORDER BY u.username")
    List<String> findActiveWorkCandidateNames(
            @org.springframework.data.repository.query.Param("prefix") String prefix,
            org.springframework.data.domain.Pageable page);

    Boolean existsByUsername(String username); // Optional: Check if username exists

    Boolean existsByEmail(String email); // Check if email exists

    Optional<User> findByExternalId(String externalId);

    /** The account an identity-provider login is linked to: provider key and subject, nothing else. */
    Optional<User> findByLoginProviderAndExternalId(String loginProvider, String externalId);

    // The users of a tenant subtree by assignment, so notification recipients stay within what the starter can see.
    List<User> findByAssignedTenant_IdIn(Collection<Long> tenantIds);

    // Add this method definition
    long countByRolesContaining(String role);

    // The collection "groups" is read along, not fetched later: the response is
    // built outside the transaction, and a lazy load fails there. Reading it
    // along also solves the per-row lazy load (one query per user instead of one
    // for all).
    @Override
    @EntityGraph(attributePaths = {"groups", "roles"}, type = EntityGraph.EntityGraphType.LOAD)
    List<User> findAll();

    @Override
    @EntityGraph(attributePaths = {"groups", "roles"}, type = EntityGraph.EntityGraphType.LOAD)
    Optional<User> findById(Long id);
}
