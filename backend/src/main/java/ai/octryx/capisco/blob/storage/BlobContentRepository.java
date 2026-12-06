package ai.octryx.capisco.blob.storage;

import org.springframework.data.jpa.repository.JpaRepository;

public interface BlobContentRepository extends JpaRepository<BlobContent, String> {
}
