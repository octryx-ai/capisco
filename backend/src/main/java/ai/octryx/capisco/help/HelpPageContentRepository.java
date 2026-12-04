package ai.octryx.capisco.help;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface HelpPageContentRepository extends JpaRepository<HelpPageContent, Long> {
    List<HelpPageContent> findByPageId(Long pageId);

    List<HelpPageContent> findByPageIdIn(Collection<Long> pageIds);

    void deleteByPageId(Long pageId);
}
