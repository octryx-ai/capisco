package ai.octryx.capisco.ontology;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface OntologyVersionRepository extends JpaRepository<OntologyVersion, Long> {

    List<OntologyVersion> findByOntologyIdOrderByVersionNumberDesc(Long ontologyId);

    Optional<OntologyVersion> findFirstByOntologyIdAndState(Long ontologyId, OntologyVersion.State state);

    Optional<OntologyVersion> findByOntologyIdAndVersionNumber(Long ontologyId, int versionNumber);

    List<OntologyVersion> findByState(OntologyVersion.State state);

    @Query("SELECT COALESCE(MAX(v.versionNumber), 0) FROM OntologyVersion v WHERE v.ontologyId = ?1")
    int highestVersion(Long ontologyId);
}
