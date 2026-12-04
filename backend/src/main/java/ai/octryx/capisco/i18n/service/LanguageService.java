package ai.octryx.capisco.i18n.service;

import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.repository.LanguageRepository;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

/**
 * Service for managing language operations
 */
@Service
public class LanguageService {

    private final LanguageRepository languageRepository;

    private final ai.octryx.capisco.i18n.repository.TranslationRepository translationRepository;

    /** Without the translations (tests that only need the languages); deleting a language then leaves its texts. */
    public LanguageService(LanguageRepository languageRepository) {
        this(languageRepository, null);
    }

    @Autowired
    public LanguageService(LanguageRepository languageRepository,
                           ai.octryx.capisco.i18n.repository.TranslationRepository translationRepository) {
        this.translationRepository = translationRepository;
        this.languageRepository = languageRepository;
    }

    /**
     * Get all registered languages
     * @return list of all languages
     */
    public List<Language> getAllLanguages() {
        return languageRepository.findAll();
    }
    
    /**
     * Get only active languages
     * @return list of active languages
     */
    public List<Language> getActiveLanguages() {
        return languageRepository.findByActiveTrue();
    }
    
    /** Get a language by its ID */
    public Optional<Language> getLanguageById(Long id) {
        return languageRepository.findById(id);
    }
    
    /** Get a language by its code */
    public Optional<Language> getLanguageByCode(String languageCode) {
        return languageRepository.findByLanguageCode(languageCode);
    }
    
    /**
     * Get the default language
     * @return the default language or empty if not set
     */
    public Optional<Language> getDefaultLanguage() {
        return languageRepository.findByDefaultLanguageTrue();
    }
    
    /** Create a new language */
    @Transactional
    public Language createLanguage(Language language) {
        if (languageRepository.existsByLanguageCode(language.getLanguageCode())) {
            throw new IllegalArgumentException("Language with code '" + language.getLanguageCode() + "' already exists");
        }
        
        // Handle default language setting
        if (language.isDefaultLanguage()) {
            // Remove default flag from any existing default language
            languageRepository.findByDefaultLanguageTrue()
                .ifPresent(existingDefault -> {
                    existingDefault.setDefaultLanguage(false);
                    languageRepository.save(existingDefault);
                });
        }
        
        return languageRepository.save(language);
    }
    
    /** Update an existing language */
    @Transactional
    public Language updateLanguage(Long id, Language languageDetails) {
        Language language = languageRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Language not found with id: " + id));
        
        // Check if the code is being changed and if it conflicts with an existing code
        if (!language.getLanguageCode().equals(languageDetails.getLanguageCode()) &&
            languageRepository.existsByLanguageCode(languageDetails.getLanguageCode())) {
            throw new IllegalArgumentException("Language with code '" + languageDetails.getLanguageCode() + "' already exists");
        }
        
        language.setLanguageCode(languageDetails.getLanguageCode());
        language.setLanguageName(languageDetails.getLanguageName());
        language.setActive(languageDetails.isActive());
        
        // Handle default language setting
        if (languageDetails.isDefaultLanguage() && !language.isDefaultLanguage()) {
            // Remove default flag from any existing default language
            languageRepository.findByDefaultLanguageTrue()
                .ifPresent(existingDefault -> {
                    existingDefault.setDefaultLanguage(false);
                    languageRepository.save(existingDefault);
                });
            language.setDefaultLanguage(true);
        } else {
            language.setDefaultLanguage(languageDetails.isDefaultLanguage());
        }
        
        return languageRepository.save(language);
    }
    
    /** Delete a language */
    @Transactional
    public void deleteLanguage(Long id) {
        Language language = languageRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Language not found with id: " + id));
        
        // Don't allow deleting the default language
        if (language.isDefaultLanguage()) {
            throw new IllegalArgumentException("Cannot delete the default language");
        }
        
        // Its texts go with it - otherwise they stay behind as orphans that nothing shows and nothing removes.
        if (translationRepository != null) translationRepository.deleteByLanguageCode(language.getLanguageCode());
        languageRepository.delete(language);
    }
    
    /**
     * Initialize the source language (English) if no language exists
     */
    @Transactional
    public void initializeDefaultLanguages() {
        if (languageRepository.count() > 0) {
            return;
        }
        
        // Create English as the default language
        Language english = new Language("en", "English", true);
        english.setDefaultLanguage(true);
        languageRepository.save(english);
        // Further languages are added by an administrator in the i18n module.
    }
}