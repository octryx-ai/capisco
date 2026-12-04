package ai.octryx.capisco.i18n.repository;

import ai.octryx.capisco.i18n.model.TranslationEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
public interface TranslationRepository extends JpaRepository<TranslationEntry, Long> {

    /**
     * Find a translation entry by language code, namespace, and key
     */
    Optional<TranslationEntry> findByLanguageCodeAndNamespaceAndTranslationKey(
            String languageCode, String namespace, String translationKey);

    /**
     * Find all translations for a specific language code
     */
    List<TranslationEntry> findByLanguageCode(String languageCode);

    List<TranslationEntry> findByLanguageCodeAndTranslationKeyIn(String languageCode, java.util.Collection<String> keys);

    List<TranslationEntry> findByTranslationKey(String translationKey);

    /**
     * Find all translations for a specific language code and namespace
     */
    List<TranslationEntry> findByLanguageCodeAndNamespace(String languageCode, String namespace);
    
    /**
     * Find all translations for a specific namespace (regardless of language)
     */
    List<TranslationEntry> findByNamespace(String namespace);
    
    /**
     * Check if a translation key exists for any language
     */
    boolean existsByTranslationKey(String translationKey);
    
    /**
     * Delete translations by language code
     */
    void deleteByLanguageCode(String languageCode);
}