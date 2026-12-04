package ai.octryx.capisco.i18n.repository;

import ai.octryx.capisco.i18n.model.Namespace;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Repository for accessing Namespace entities in the database.
 */
@Repository
public interface NamespaceRepository extends JpaRepository<Namespace, Long> {
    
    /** Find a namespace by its key */
    Optional<Namespace> findByNamespaceKey(String namespaceKey);
    
    /** Check if a namespace exists with the given key */
    boolean existsByNamespaceKey(String namespaceKey);
    
    /**
     * Find all active namespaces
     * @return list of active namespaces
     */
    List<Namespace> findByActiveTrue();
    
    /**
     * Find all public namespaces that are also active
     * @return list of public active namespaces
     */
    List<Namespace> findByIsPublicTrueAndActiveTrue();
    
    /**
     * Find all non-public (authenticated) namespaces that are also active
     * @return list of authenticated active namespaces
     */
    List<Namespace> findByIsPublicFalseAndActiveTrue();
}