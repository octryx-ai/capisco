package ai.octryx.capisco.i18n.service;

import ai.octryx.capisco.i18n.model.Namespace;
import ai.octryx.capisco.i18n.repository.NamespaceRepository;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.Optional;

/**
 * Service for managing namespace operations
 */
@Service
public class NamespaceService {

    private static final Logger logger = LoggerFactory.getLogger(NamespaceService.class);
    
    private final NamespaceRepository namespaceRepository;

    @Autowired
    public NamespaceService(NamespaceRepository namespaceRepository) {
        this.namespaceRepository = namespaceRepository;
    }

    /**
     * Get all registered namespaces
     * @return list of all namespaces
     */
    public List<Namespace> getAllNamespaces() {
        return namespaceRepository.findAll();
    }
    
    /**
     * Get only active namespaces
     * @return list of active namespaces
     */
    public List<Namespace> getActiveNamespaces() {
        return namespaceRepository.findByActiveTrue();
    }
    
    /**
     * Get public active namespaces (available without authentication)
     * @return list of public active namespaces
     */
    public List<Namespace> getPublicNamespaces() {
        return namespaceRepository.findByIsPublicTrueAndActiveTrue();
    }
    
    /**
     * Get authenticated-only active namespaces
     * @return list of authenticated active namespaces
     */
    public List<Namespace> getAuthenticatedNamespaces() {
        return namespaceRepository.findByIsPublicFalseAndActiveTrue();
    }
    
    /** Get a namespace by its ID */
    public Optional<Namespace> getNamespaceById(Long id) {
        return namespaceRepository.findById(id);
    }
    
    /** Get a namespace by its key */
    public Optional<Namespace> getNamespaceByKey(String namespaceKey) {
        return namespaceRepository.findByNamespaceKey(namespaceKey);
    }
    
    /** Create a new namespace */
    @Transactional
    public Namespace createNamespace(Namespace namespace) {
        if (namespaceRepository.existsByNamespaceKey(namespace.getNamespaceKey())) {
            throw new IllegalArgumentException("Namespace with key '" + namespace.getNamespaceKey() + "' already exists");
        }
        
        return namespaceRepository.save(namespace);
    }
    
    /** Update an existing namespace */
    @Transactional
    public Namespace updateNamespace(Long id, Namespace namespaceDetails) {
        Namespace namespace = namespaceRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Namespace not found with id: " + id));
        
        // Check if the key is being changed and if it conflicts with an existing key
        if (!namespace.getNamespaceKey().equals(namespaceDetails.getNamespaceKey()) &&
            namespaceRepository.existsByNamespaceKey(namespaceDetails.getNamespaceKey())) {
            throw new IllegalArgumentException("Namespace with key '" + namespaceDetails.getNamespaceKey() + "' already exists");
        }
        
        namespace.setNamespaceKey(namespaceDetails.getNamespaceKey());
        namespace.setDisplayName(namespaceDetails.getDisplayName());
        namespace.setDescription(namespaceDetails.getDescription());
        namespace.setPublic(namespaceDetails.isPublic());
        namespace.setActive(namespaceDetails.isActive());
        
        return namespaceRepository.save(namespace);
    }
    
    /** Delete a namespace */
    @Transactional
    public void deleteNamespace(Long id) {
        Namespace namespace = namespaceRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Namespace not found with id: " + id));
        
        // Don't allow deleting core namespaces
        if ("translation".equals(namespace.getNamespaceKey()) || "common".equals(namespace.getNamespaceKey())) {
            throw new IllegalArgumentException("Cannot delete core namespace: " + namespace.getNamespaceKey());
        }
        
        namespaceRepository.delete(namespace);
    }
    
    /**
     * Initialize default namespaces if none exist
     */
    @Transactional
    public void initializeDefaultNamespaces() {
        if (namespaceRepository.count() > 0) {
            return;
        }
        
        logger.info("Initializing default namespaces");
        
        // Create 'translation' namespace (public) as the default namespace
        if (!namespaceRepository.existsByNamespaceKey("translation")) {
            Namespace translationNs = new Namespace(
                "translation", 
                "General Translations", 
                "Default namespace for general translations, publicly accessible",
                true // public
            );
            namespaceRepository.save(translationNs);
        }
        
        // Create 'common' namespace (public) for common UI elements
        if (!namespaceRepository.existsByNamespaceKey("common")) {
            Namespace commonNs = new Namespace(
                "common", 
                "Common UI Elements", 
                "Namespace for common UI elements like buttons, labels, etc.",
                true // public
            );
            namespaceRepository.save(commonNs);
        }
        
        // Create 'core' namespace (authenticated) for admin/system features
        if (!namespaceRepository.existsByNamespaceKey("core")) {
            Namespace coreNs = new Namespace(
                "core", 
                "Core System", 
                "Core system translations, requires authentication",
                false // not public
            );
            namespaceRepository.save(coreNs);
        }
    }
    
    /**
     * Update core namespaces to ensure correct visibility settings
     * This fixes any existing namespaces that might have incorrect settings
     */
    @Transactional
    public void updateCoreNamespacesVisibility() {
        logger.info("Updating core namespace visibility settings");
        
        // Make sure translation and common namespaces are public
        Optional<Namespace> translationNs = namespaceRepository.findByNamespaceKey("translation");
        if (translationNs.isPresent() && !translationNs.get().isPublic()) {
            Namespace ns = translationNs.get();
            ns.setPublic(true);
            namespaceRepository.save(ns);
            logger.info("Updated 'translation' namespace to be public");
        }
        
        Optional<Namespace> commonNs = namespaceRepository.findByNamespaceKey("common");
        if (commonNs.isPresent() && !commonNs.get().isPublic()) {
            Namespace ns = commonNs.get();
            ns.setPublic(true);
            namespaceRepository.save(ns);
            logger.info("Updated 'common' namespace to be public");
        }
        
        // Make sure core namespace is authenticated-only (not public)
        Optional<Namespace> coreNs = namespaceRepository.findByNamespaceKey("core");
        if (coreNs.isPresent() && coreNs.get().isPublic()) {
            Namespace ns = coreNs.get();
            ns.setPublic(false);
            namespaceRepository.save(ns);
            logger.info("Updated 'core' namespace to be authenticated-only");
        }
    }
}