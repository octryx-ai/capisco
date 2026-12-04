package ai.octryx.capisco.script.repository;

import ai.octryx.capisco.script.model.ScriptFolder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ScriptFolderRepository extends JpaRepository<ScriptFolder, Long> {
    List<ScriptFolder> findByParentId(Long parentId);

    List<ScriptFolder> findByParentIdIsNull();
}
