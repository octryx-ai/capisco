package ai.octryx.capisco.ontology.fields;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface ObjectFieldChangeRepository extends JpaRepository<ObjectFieldChange, Long> {

    List<ObjectFieldChange> findTop100ByOntologyIdAndTypeKeyInAndObjectIdOrderByChangedAtDescIdDesc(
            Long ontologyId, Collection<String> typeKeys, String objectId);
}
