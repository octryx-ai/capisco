package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.AppBuilderAttachment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AppBuilderAttachmentRepository extends JpaRepository<AppBuilderAttachment, Long> {

    List<AppBuilderAttachment> findByEntityKeyIgnoreCaseAndEntityValueAndDeletedFalseOrderByUploadedAtDesc(
            String entityKey, String entityValue);
}
