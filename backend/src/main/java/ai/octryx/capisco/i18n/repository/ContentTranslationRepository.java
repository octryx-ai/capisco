package ai.octryx.capisco.i18n.repository;

import ai.octryx.capisco.i18n.model.ContentTranslation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface ContentTranslationRepository extends JpaRepository<ContentTranslation, Long> {
    List<ContentTranslation> findByLanguageCodeAndSourceHashIn(String languageCode, Collection<String> hashes);
}
