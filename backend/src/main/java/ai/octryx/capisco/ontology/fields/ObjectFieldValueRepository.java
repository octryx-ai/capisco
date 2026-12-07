package ai.octryx.capisco.ontology.fields;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface ObjectFieldValueRepository extends JpaRepository<ObjectFieldValue, Long> {

    List<ObjectFieldValue> findByOntologyIdAndTypeKeyInAndObjectId(Long ontologyId, Collection<String> typeKeys,
                                                                   String objectId);

    List<ObjectFieldValue> findByOntologyIdAndTypeKeyInAndObjectIdIn(Long ontologyId, Collection<String> typeKeys,
                                                                     Collection<String> objectIds);

    List<ObjectFieldValue> findTop1000ByOntologyIdAndTypeKeyAndFieldKeyAndTextValue(Long ontologyId, String typeKey,
                                                                                    String fieldKey, String textValue);
}
