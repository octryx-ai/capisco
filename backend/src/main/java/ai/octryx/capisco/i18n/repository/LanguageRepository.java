package ai.octryx.capisco.i18n.repository;

import ai.octryx.capisco.i18n.model.Language;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Repository for accessing Language entities in the database.
 */
@Repository
public interface LanguageRepository extends JpaRepository<Language, Long> {
    
    /** Find a language by its code */
    Optional<Language> findByLanguageCode(String languageCode);
    
    /** Check if a language exists with the given code */
    boolean existsByLanguageCode(String languageCode);
    
    /**
     * Find all active languages
     * @return list of active languages
     */
    List<Language> findByActiveTrue();
    
    /**
     * Find the default language
     * @return the default language, if set
     */
    Optional<Language> findByDefaultLanguageTrue();
}