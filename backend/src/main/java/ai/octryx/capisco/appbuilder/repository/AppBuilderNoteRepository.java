package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.AppBuilderNote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AppBuilderNoteRepository extends JpaRepository<AppBuilderNote, Long> {

    List<AppBuilderNote> findByEntityKeyIgnoreCaseAndEntityValueAndDeletedFalseOrderByCreatedAtDesc(
            String entityKey, String entityValue);
}
