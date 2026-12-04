package ai.octryx.capisco.i18n.controller;

import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.model.Namespace;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.service.LanguageService;
import ai.octryx.capisco.i18n.service.NamespaceService;
import ai.octryx.capisco.i18n.service.TranslationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.HashSet;
import java.util.List;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Translation texts. Reading needs a sign-in ("nothing at all without a sign-in" - the export alone handed out the
 * private namespace "core"); the login form uses its built-in texts.
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/translations")
public class TranslationController {

    private static final Logger logger = LoggerFactory.getLogger(TranslationController.class);
    
    private final TranslationService translationService;
    private final LanguageService languageService;
    private final NamespaceService namespaceService;

    @Autowired
    public TranslationController(TranslationService translationService, 
                                LanguageService languageService,
                                NamespaceService namespaceService) {
        this.translationService = translationService;
        this.languageService = languageService;
        this.namespaceService = namespaceService;
    }

    /** Get all translations for a specific language */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/{languageCode}")
    public ResponseEntity<Map<String, Map<String, String>>> getTranslationsForLanguage(
            @PathVariable String languageCode,
            @RequestParam(defaultValue = "false") boolean authenticated) {
        
        // Check if language exists, but don't fail if it doesn't
        boolean languageExists = languageService.getLanguageByCode(languageCode).isPresent();
        if (!languageExists) {
            logger.warn("Requested translations for non-existent language: {}", languageCode);
            // Return empty map for non-existent language
            return ResponseEntity.ok(new HashMap<>());
        }
        
        // For this endpoint, we'll always provide public translations for unauthenticated requests
        // instead of returning a 401/403
        Map<String, Map<String, String>> translations = translationService.getTranslationsForLanguage(languageCode, authenticated);
        
        // If no translations found, return empty object (not 404) to allow frontend to initialize
        if (translations.isEmpty()) {
            return ResponseEntity.ok(new HashMap<>());
        }
        
        return ResponseEntity.ok(translations);
    }

    /** Get translations for a specific namespace and language */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/{languageCode}/{namespace}")
    public ResponseEntity<Map<String, String>> getTranslationsForNamespace(
            @PathVariable String languageCode,
            @PathVariable String namespace,
            @RequestParam(defaultValue = "false") boolean authenticated) {
        
        // Check if language exists, but don't fail if it doesn't
        boolean languageExists = languageService.getLanguageByCode(languageCode).isPresent();
        if (!languageExists) {
            logger.warn("Requested translations for non-existent language: {} in namespace: {}", languageCode, namespace);
            // Return empty map for non-existent language
            return ResponseEntity.ok(new HashMap<>());
        }
        
        // Check if namespace exists and is accessible
        Optional<Namespace> namespaceObj = namespaceService.getNamespaceByKey(namespace);
        if (namespaceObj.isEmpty()) {
            logger.warn("Requested translations for non-existent namespace: {}", namespace);
            return ResponseEntity.ok(new HashMap<>());
        }
        
        // Check namespace access rights
        if (!namespaceObj.get().isPublic() && !authenticated) {
            logger.warn("Unauthenticated access attempt to restricted namespace: {}", namespace);
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new HashMap<>());
        }
        
        Map<String, String> translations = translationService.getTranslationsForNamespace(languageCode, namespace);
        
        // If no translations found, return empty object (not 404) to allow frontend to initialize
        if (translations.isEmpty()) {
            return ResponseEntity.ok(new HashMap<>());
        }
        
        return ResponseEntity.ok(translations);
    }

    /** Get a single translation */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/{languageCode}/{namespace}/{key}")
    public ResponseEntity<String> getTranslation(
            @PathVariable String languageCode,
            @PathVariable String namespace,
            @PathVariable("key") String translationKey,
            @RequestParam(defaultValue = "false") boolean authenticated) {
        
        // Check namespace access rights
        Optional<Namespace> namespaceObj = namespaceService.getNamespaceByKey(namespace);
        if (namespaceObj.isPresent() && !namespaceObj.get().isPublic() && !authenticated) {
            logger.warn("Unauthenticated access attempt to restricted namespace: {}", namespace);
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        
        String translationValue = translationService.getTranslation(languageCode, namespace, translationKey);
        
        if (translationValue == null) {
            // Fall back to English if not found
            if (!languageCode.equals("en")) {
                translationValue = translationService.getTranslation("en", namespace, translationKey);
            }
            
            // If still not found, return 404
            if (translationValue == null) {
                return ResponseEntity.notFound().build();
            }
        }
        
        return ResponseEntity.ok(translationValue);
    }

    /** Add or update a translation */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{languageCode}/{namespace}/{key}")
    public ResponseEntity<TranslationEntry> addUpdateTranslation(
            @PathVariable String languageCode,
            @PathVariable String namespace,
            @PathVariable("key") String translationKey,
            @RequestBody String translationValue) {
        
        // Check if the language exists
        Optional<Language> language = languageService.getLanguageByCode(languageCode);
        if (!language.isPresent()) {
            logger.warn("Attempted to add translation for non-existent language: {}", languageCode);
            return ResponseEntity.badRequest().build();
        }
        
        // Check if the namespace exists and is active
        Optional<Namespace> namespaceObj = namespaceService.getNamespaceByKey(namespace);
        if (namespaceObj.isEmpty() || !namespaceObj.get().isActive()) {
            logger.warn("Attempted to add translation for non-existent or inactive namespace: {}", namespace);
            return ResponseEntity.badRequest().build();
        }
        
        TranslationEntry savedEntry = translationService.saveTranslation(
                languageCode, namespace, translationKey, translationValue);
        
        return ResponseEntity.status(HttpStatus.CREATED).body(savedEntry);
    }

    /** Add or update multiple translations for a namespace */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{languageCode}/{namespace}")
    public ResponseEntity<Map<String, String>> addUpdateTranslations(
            @PathVariable String languageCode,
            @PathVariable String namespace,
            @RequestBody Map<String, String> translations) {
        
        // Check if the language exists
        if (!languageService.getLanguageByCode(languageCode).isPresent()) {
            Map<String, String> errorResponse = new HashMap<>();
            errorResponse.put("error", "Language with code '" + languageCode + "' does not exist");
            return ResponseEntity.badRequest().body(errorResponse);
        }
        
        // Check if the namespace exists
        if (!namespaceService.getNamespaceByKey(namespace).isPresent()) {
            Map<String, String> errorResponse = new HashMap<>();
            errorResponse.put("error", "Namespace with key '" + namespace + "' does not exist");
            return ResponseEntity.badRequest().body(errorResponse);
        }
        
        translationService.saveTranslations(languageCode, namespace, translations);
        
        Map<String, String> response = new HashMap<>();
        response.put("status", "success");
        response.put("message", translations.size() + " translations added/updated");
        
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /** Delete a translation */
    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{languageCode}/{namespace}/{key}")
    public ResponseEntity<Void> deleteTranslation(
            @PathVariable String languageCode,
            @PathVariable String namespace,
            @PathVariable("key") String translationKey) {
        
        translationService.deleteTranslation(languageCode, namespace, translationKey);
        
        return ResponseEntity.noContent().build();
    }

    /** Get all translation keys for a namespace */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/keys/{namespace}")
    public ResponseEntity<Set<String>> getTranslationKeys(@PathVariable String namespace) {
        try {
            // Verify namespace exists and is active
            Optional<Namespace> namespaceObj = namespaceService.getNamespaceByKey(namespace);
            if (namespaceObj.isEmpty() || !namespaceObj.get().isActive()) {
                logger.warn("Requested translation keys for non-existent or inactive namespace: {}", namespace);
                return ResponseEntity.ok(new HashSet<>());
            }
            
            Set<String> keys = translationService.getAllKeysForNamespace(namespace);
            return ResponseEntity.ok(keys);
        } catch (Exception e) {
            logger.warn("Error retrieving translation keys for namespace {}: {}", namespace, e.getMessage());
            // Return empty set instead of error
            return ResponseEntity.ok(new HashSet<>());
        }
    }
    
    /**
     * Get all registered namespaces with their keys
     * @return list of namespace objects or keys
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/namespaces")
    public ResponseEntity<List<Map<String, Object>>> getRegisteredNamespaces(
            @RequestParam(defaultValue = "false") boolean keysOnly,
            @RequestParam(defaultValue = "false") boolean authenticated) {
        
        List<Namespace> namespaces;
        if (authenticated) {
            // If authenticated, get all active namespaces
            namespaces = namespaceService.getActiveNamespaces();
        } else {
            // If not authenticated, only get public namespaces
            namespaces = namespaceService.getPublicNamespaces();
        }
        
        if (keysOnly) {
            List<Map<String, Object>> result = namespaces.stream()
                .map(ns -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("key", ns.getNamespaceKey());
                    map.put("displayName", ns.getDisplayName());
                    return map;
                })
                .collect(Collectors.toList());
            return ResponseEntity.ok(result);
        } else {
            List<Map<String, Object>> result = namespaces.stream()
                .map(ns -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("id", ns.getId());
                    map.put("key", ns.getNamespaceKey());
                    map.put("displayName", ns.getDisplayName());
                    map.put("description", ns.getDescription());
                    map.put("isPublic", ns.isPublic());
                    return map;
                })
                .collect(Collectors.toList());
            return ResponseEntity.ok(result);
        }
    }
}
