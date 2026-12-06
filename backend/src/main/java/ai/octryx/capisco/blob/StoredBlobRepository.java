package ai.octryx.capisco.blob;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface StoredBlobRepository extends JpaRepository<StoredBlob, Long> {

    Optional<StoredBlob> findByBlobUid(String blobUid);

    List<StoredBlob> findByOwnerKindAndOwnerRefAndDeletedFalseOrderByIdAsc(String ownerKind, String ownerRef);

    List<StoredBlob> findByOwnerKindAndOwnerRefInAndDeletedFalseOrderByIdAsc(String ownerKind, Collection<String> refs);
}
