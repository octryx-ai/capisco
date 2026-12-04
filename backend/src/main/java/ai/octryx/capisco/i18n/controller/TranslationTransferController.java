package ai.octryx.capisco.i18n.controller;

import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.model.Namespace;
import ai.octryx.capisco.i18n.service.LanguageService;
import ai.octryx.capisco.i18n.service.NamespaceService;
import ai.octryx.capisco.i18n.service.TranslationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** Whole-language export and import of translation texts, plus the default setup. */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/translations")
public class TranslationTransferController {

    private static final Logger logger = LoggerFactory.getLogger(TranslationTransferController.class);

    private final TranslationService translationService;
    private final LanguageService languageService;
    private final NamespaceService namespaceService;

    public TranslationTransferController(TranslationService translationService,
                                         LanguageService languageService,
                                         NamespaceService namespaceService) {
        this.translationService = translationService;
        this.languageService = languageService;
        this.namespaceService = namespaceService;
    }

    /** Export all translations for a specific language */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/export/{languageCode}")
    public ResponseEntity<?> exportLanguageTranslations(@PathVariable String languageCode) {
        Optional<Language> languageOpt = languageService.getLanguageByCode(languageCode);

        if (!languageOpt.isPresent()) {
            Map<String, String> errorResponse = new HashMap<>();
            errorResponse.put("error", "Language with code '" + languageCode + "' does not exist");
            return ResponseEntity.badRequest().body(errorResponse);
        }

        Map<String, Map<String, String>> translations = translationService.getTranslationsForLanguage(languageCode);

        Map<String, Object> result = new HashMap<>();
        result.put("languageCode", languageCode);
        result.put("languageName", languageOpt.get().getLanguageName());
        result.put("translations", translations);

        return ResponseEntity.ok(result);
    }

    /** Import translations from JSON */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/import")
    public ResponseEntity<?> importLanguageTranslations(@RequestBody Map<String, Object> importData) {
        try {
            String languageCode = (String) importData.get("languageCode");
            String languageName = (String) importData.get("languageName");

            if (languageCode == null || languageName == null) {
                Map<String, String> errorResponse = new HashMap<>();
                errorResponse.put("error", "Missing required fields: languageCode and languageName");
                return ResponseEntity.badRequest().body(errorResponse);
            }

            // Check if the language exists, if not create it
            Optional<Language> languageOpt = languageService.getLanguageByCode(languageCode);
            if (!languageOpt.isPresent()) {
                Language newLanguage = new Language(languageCode, languageName, true);
                languageService.createLanguage(newLanguage);
            }

            // Get the translations from the import data
            Map<String, Map<String, String>> translations = (Map<String, Map<String, String>>) importData.get("translations");

            if (translations == null || translations.isEmpty()) {
                Map<String, String> errorResponse = new HashMap<>();
                errorResponse.put("error", "No translations found in import data");
                return ResponseEntity.badRequest().body(errorResponse);
            }

            // Save the translations and ensure namespaces exist
            int totalCount = 0;
            for (Map.Entry<String, Map<String, String>> namespaceEntry : translations.entrySet()) {
                String namespace = namespaceEntry.getKey();
                Map<String, String> namespaceTranslations = namespaceEntry.getValue();

                // Check if the namespace exists, if not, check if it's a known namespace
                if (!namespaceService.getNamespaceByKey(namespace).isPresent()) {
                    // Create namespace if it's one of the standard ones
                    if ("translation".equals(namespace) || "common".equals(namespace) || "core".equals(namespace)) {
                        boolean isPublic = !"core".equals(namespace);
                        Namespace newNamespace = new Namespace(
                            namespace,
                            "translation".equals(namespace) ? "General Translations" :
                            "common".equals(namespace) ? "Common UI Elements" : "Core System",
                            "Auto-created during import",
                            isPublic
                        );
                        namespaceService.createNamespace(newNamespace);
                        logger.info("Created namespace {} during import", namespace);
                    } else {
                        logger.warn("Skipping unknown namespace during import: {}", namespace);
                        continue;
                    }
                }

                translationService.saveTranslations(languageCode, namespace, namespaceTranslations);
                totalCount += namespaceTranslations.size();
            }

            Map<String, String> response = new HashMap<>();
            response.put("status", "success");
            response.put("message", "Imported " + totalCount + " translations for language '" + languageName + "' (" + languageCode + ")");

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, String> errorResponse = new HashMap<>();
            errorResponse.put("error", "Failed to import translations: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
        }
    }

    /**
     * Get all available languages in the system
     * @return list of language codes
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/languages")
    public ResponseEntity<Set<String>> getAllLanguages() {
        Set<String> languages = translationService.getAllLanguages();
        return ResponseEntity.ok(languages);
    }

    /**
     * Initialize default translations (used for system setup)
     * @return success status
     */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/init")
    public ResponseEntity<Map<String, String>> initializeDefaultTranslations() {
        // Initialize namespaces first
        namespaceService.initializeDefaultNamespaces();

        // Ensure that existing namespaces have correct visibility settings
        namespaceService.updateCoreNamespacesVisibility();

        // Initialize languages
        languageService.initializeDefaultLanguages();

        // Then initialize translations
        translationService.initializeDefaultTranslations();

        Map<String, String> response = new HashMap<>();
        response.put("status", "success");
        response.put("message", "Default translations initialized");

        return ResponseEntity.ok(response);
    }
}
