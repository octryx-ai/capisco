package ai.octryx.capisco.i18n.repository;

import ai.octryx.capisco.i18n.model.GlossaryEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface GlossaryRepository extends JpaRepository<GlossaryEntry, Long> {
    List<GlossaryEntry> findByLanguageCodeOrderByTermAsc(String languageCode);
    List<GlossaryEntry> findAllByOrderByTermAscLanguageCodeAsc();
}
