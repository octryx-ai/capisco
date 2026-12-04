package ai.octryx.capisco.auth.data;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface OAuthProviderRepository extends JpaRepository<OAuthProvider, Long> {
    // Serialised outside a transaction, so both (set) collections are fetched along.
    @EntityGraph(attributePaths = {"scopes", "allowedEmailDomains"}, type = EntityGraph.EntityGraphType.LOAD)
    List<OAuthProvider> findByEnabledTrue();
    Optional<OAuthProvider> findByTypeIgnoreCase(String type);

    // Serialised outside a transaction, so both (set) collections are fetched along.
    @Override
    @EntityGraph(attributePaths = {"scopes", "allowedEmailDomains"}, type = EntityGraph.EntityGraphType.LOAD)
    java.util.List<OAuthProvider> findAll();
}
