package ai.octryx.capisco.i18n.service;

import ai.octryx.capisco.i18n.model.Namespace;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.repository.NamespaceRepository;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class TranslationService {

    private static final Logger logger = LoggerFactory.getLogger(TranslationService.class);

    private final TranslationRepository translationRepository;
    private final NamespaceRepository namespaceRepository;

    @Autowired
    public TranslationService(TranslationRepository translationRepository, NamespaceRepository namespaceRepository) {
        this.translationRepository = translationRepository;
        this.namespaceRepository = namespaceRepository;
    }

    /** Get all translations for a specific language organized by namespace */
    public Map<String, Map<String, String>> getTranslationsForLanguage(String languageCode) {
        try {
            List<TranslationEntry> translations = translationRepository.findByLanguageCode(languageCode);

            Map<String, Map<String, String>> result = new HashMap<>();

            // Group by namespace
            for (TranslationEntry translation : translations) {
                String namespace = translation.getNamespace();
                // Help texts are assembled on the server (a section for some roles only must not reach everybody).
                if (ai.octryx.capisco.i18n.sync.TextRegistry.HELP_NAMESPACE.equals(namespace)) continue;
                String key = translation.getTranslationKey();
                String value = translation.getTranslationValue();

                result.computeIfAbsent(namespace, k -> new HashMap<>()).put(key, value);
            }

            return result;
        } catch (Exception e) {
            logger.error("Error retrieving translations for language {}", languageCode, e);
            return new HashMap<>();
        }
    }

    /** Get all translations for a specific language organized by namespace, filtered by access type */
    public Map<String, Map<String, String>> getTranslationsForLanguage(String languageCode, boolean isAuthenticated) {
        try {
            Map<String, Map<String, String>> allTranslations = getTranslationsForLanguage(languageCode);

            // If user is authenticated, return all translations
            if (isAuthenticated) {
                return allTranslations;
            }

            // Otherwise, filter to only include public namespaces
            Map<String, Map<String, String>> publicTranslations = new HashMap<>();
            List<Namespace> publicNamespaces = namespaceRepository.findByIsPublicTrueAndActiveTrue();
            Set<String> publicNamespaceKeys = publicNamespaces.stream()
                .map(Namespace::getNamespaceKey)
                .collect(Collectors.toSet());

            for (String namespace : allTranslations.keySet()) {
                if (publicNamespaceKeys.contains(namespace)) {
                    publicTranslations.put(namespace, allTranslations.get(namespace));
                }
            }

            return publicTranslations;
        } catch (Exception e) {
            logger.error("Error retrieving translations for language {} with auth {}", languageCode, isAuthenticated, e);
            return new HashMap<>();
        }
    }

    /** Get translations for a specific language and namespace */
    public Map<String, String> getTranslationsForNamespace(String languageCode, String namespace) {
        try {
            // Validate that the namespace exists and is active
            Optional<Namespace> namespaceObj = namespaceRepository.findByNamespaceKey(namespace);
            if (namespaceObj.isEmpty() || !namespaceObj.get().isActive()) {
                logger.warn("Requested translations for non-existent or inactive namespace: {}", namespace);
                return new HashMap<>();
            }

            if (ai.octryx.capisco.i18n.sync.TextRegistry.HELP_NAMESPACE.equals(namespace)) return new HashMap<>();
            List<TranslationEntry> translations = translationRepository.findByLanguageCodeAndNamespace(languageCode, namespace);

            return translations.stream()
                    .collect(Collectors.toMap(
                            TranslationEntry::getTranslationKey,
                            TranslationEntry::getTranslationValue,
                            (existing, replacement) -> existing // In case of duplicate keys, keep first one
                    ));
        } catch (Exception e) {
            logger.error("Error retrieving translations for language {} and namespace {}", languageCode, namespace, e);
            return new HashMap<>();
        }
    }

    /** Get a single translation entry */
    public String getTranslation(String languageCode, String namespace, String translationKey) {
        // Check if namespace exists and is active
        Optional<Namespace> namespaceObj = namespaceRepository.findByNamespaceKey(namespace);
        if (namespaceObj.isEmpty() || !namespaceObj.get().isActive()) {
            logger.warn("Requested translation from non-existent or inactive namespace: {}", namespace);
            return null;
        }

        if (ai.octryx.capisco.i18n.sync.TextRegistry.HELP_NAMESPACE.equals(namespace)) return null;
        return translationRepository
                .findByLanguageCodeAndNamespaceAndTranslationKey(languageCode, namespace, translationKey)
                .map(TranslationEntry::getTranslationValue)
                .orElse(null);
    }

    /** Add or update a translation entry */
    @Transactional
    public TranslationEntry saveTranslation(String languageCode, String namespace,
                                             String translationKey, String translationValue) {
        // Ensure namespace exists
        Optional<Namespace> namespaceObj = namespaceRepository.findByNamespaceKey(namespace);
        if (namespaceObj.isEmpty()) {
            logger.warn("Attempted to save translation to non-existent namespace: {}", namespace);
            // Auto-create namespace if it's one of the core ones
            if ("translation".equals(namespace) || "common".equals(namespace) || "core".equals(namespace)) {
                boolean isPublic = "translation".equals(namespace) || "common".equals(namespace);
                String displayName = "translation".equals(namespace) ? "General Translations" :
                                     "common".equals(namespace) ? "Common UI Elements" : "Core System";
                String description = "Auto-created namespace";

                Namespace newNamespace = new Namespace(namespace, displayName, description, isPublic);
                namespaceRepository.save(newNamespace);
                logger.info("Auto-created namespace: {}", namespace);
            } else {
                throw new IllegalArgumentException("Namespace does not exist: " + namespace);
            }
        }

        Optional<TranslationEntry> existingTranslation = translationRepository
                .findByLanguageCodeAndNamespaceAndTranslationKey(languageCode, namespace, translationKey);

        TranslationEntry entry;
        if (existingTranslation.isPresent()) {
            entry = existingTranslation.get();
            entry.setTranslationValue(translationValue);
        } else {
            entry = new TranslationEntry(languageCode, translationKey, translationValue, namespace);
        }

        return translationRepository.save(entry);
    }

    /** Save multiple translation entries at once */
    @Transactional
    public void saveTranslations(String languageCode, String namespace, Map<String, String> translations) {
        // Ensure namespace exists
        if (!namespaceRepository.existsByNamespaceKey(namespace)) {
            // Auto-create namespace if it's one of the core ones
            if ("translation".equals(namespace) || "common".equals(namespace) || "core".equals(namespace)) {
                // Make all core namespaces public to ensure access for everyone
                boolean isPublic = true;
                String displayName = "translation".equals(namespace) ? "General Translations" :
                                     "common".equals(namespace) ? "Common UI Elements" : "Core System";
                String description = "Auto-created namespace";

                Namespace newNamespace = new Namespace(namespace, displayName, description, isPublic);
                namespaceRepository.save(newNamespace);
                logger.info("Auto-created namespace: {} with public access: {}", namespace, isPublic);
            } else {
                throw new IllegalArgumentException("Namespace does not exist: " + namespace);
            }
        }

        translations.forEach((key, value) -> saveTranslation(languageCode, namespace, key, value));
    }

    /** Delete a translation entry by language, namespace and key */
    @Transactional
    public void deleteTranslation(String languageCode, String namespace, String translationKey) {
        translationRepository
                .findByLanguageCodeAndNamespaceAndTranslationKey(languageCode, namespace, translationKey)
                .ifPresent(translationRepository::delete);
    }

    /**
     * Get all available languages in the system
     * @return list of language codes
     */
    public Set<String> getAllLanguages() {
        return translationRepository.findAll().stream()
                .map(TranslationEntry::getLanguageCode)
                .collect(Collectors.toSet());
    }

    /** All translation keys of a namespace, collected over every language. */
    public Set<String> getAllKeysForNamespace(String namespace) {
        try {
            if (namespace == null || namespace.isBlank()) {
                logger.warn("Attempted to get keys for null or blank namespace");
                return new HashSet<>();
            }

            // Check if namespace exists and is active
            Optional<Namespace> namespaceObj = namespaceRepository.findByNamespaceKey(namespace);
            if (namespaceObj.isEmpty() || !namespaceObj.get().isActive()) {
                logger.warn("Requested keys for non-existent or inactive namespace: {}", namespace);
                return new HashSet<>();
            }

            List<TranslationEntry> entries = translationRepository.findByNamespace(namespace);
            return entries.stream()
                    .map(TranslationEntry::getTranslationKey)
                    .collect(Collectors.toSet());
        } catch (Exception e) {
            logger.error("Error retrieving keys for namespace {}", namespace, e);
            return new HashSet<>();
        }
    }

    /**
     * Initialize default translations for English (fallback language)
     */
    @Transactional
    public void initializeDefaultTranslations() {
        // Check if there are already translations
        if (translationRepository.count() > 0) {
            return;
        }

        // Add default English translations
        Map<String, String> defaultTranslations = new HashMap<>();
        defaultTranslations.put("app.title", "Capisco");
        defaultTranslations.put("app.welcome", "Welcome to Capisco");
        defaultTranslations.put("savebutton", "Save");
        defaultTranslations.put("cancelbutton", "Cancel");
        defaultTranslations.put("deletebutton", "Delete");

        // Add navigation items
        defaultTranslations.put("navigation.dashboard", "Dashboard");
        defaultTranslations.put("navigation.users", "Users");
        defaultTranslations.put("navigation.groups", "Groups");
        defaultTranslations.put("navigation.roles", "Roles");
        defaultTranslations.put("navigation.settings", "Settings");
        defaultTranslations.put("navigation.help", "Help");
        defaultTranslations.put("navigation.system", "System");

        saveTranslations("en", "translation", defaultTranslations);

        // Add core system translations
        Map<String, String> coreTranslations = new HashMap<>();
        coreTranslations.put("actions.search", "Search");
        coreTranslations.put("actions.add", "Add");
        coreTranslations.put("actions.edit", "Edit");
        coreTranslations.put("actions.delete", "Delete");
        coreTranslations.put("actions.save", "Save");
        coreTranslations.put("actions.cancel", "Cancel");

        saveTranslations("en", "core", coreTranslations);
    }
}