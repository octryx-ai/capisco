package ai.octryx.capisco.blob.storage;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/** File content kept in the application database (the default storage). */
@Entity
@Table(name = "stored_blob_content")
@Getter
@Setter
public class BlobContent {

    @Id
    @Column(name = "storage_key", length = 80)
    private String storageKey;

    @Column(name = "content", columnDefinition = "bytea", nullable = false)
    private byte[] content;
}
