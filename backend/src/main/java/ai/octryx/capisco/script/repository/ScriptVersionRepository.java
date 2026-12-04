package ai.octryx.capisco.script.repository;

import ai.octryx.capisco.script.model.ScriptVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ScriptVersionRepository extends JpaRepository<ScriptVersion, Long> {
    List<ScriptVersion> findByScriptIdOrderByVersionNumberDesc(Long scriptId);

    Optional<ScriptVersion> findByScriptIdAndVersionNumber(Long scriptId, Integer versionNumber);

    @Query(
            "SELECT v FROM ScriptVersion v WHERE v.scriptId = :scriptId AND v.versionNumber ="
                + " (SELECT MAX(v2.versionNumber) FROM ScriptVersion v2 WHERE v2.scriptId ="
                + " :scriptId)")
    Optional<ScriptVersion> findLatestVersion(@Param("scriptId") Long scriptId);

    Optional<ScriptVersion> findByScriptIdAndDraftTrue(Long scriptId);

    Optional<ScriptVersion> findByScriptIdAndActiveTrue(Long scriptId);
}
