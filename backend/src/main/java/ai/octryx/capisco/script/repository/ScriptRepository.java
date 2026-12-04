package ai.octryx.capisco.script.repository;

import ai.octryx.capisco.script.model.Script;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ScriptRepository extends JpaRepository<Script, Long> {
    List<Script> findByFolderId(Long folderId);

    List<Script> findByFolderIdIsNull();
}
