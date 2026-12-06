package ai.octryx.capisco.blob.storage;

/** Where file content lives. Keys are random ids the host makes, never a name from a client. */
public interface BlobStorage {

    /** The value stored on the metadata row, e.g. {@code DATABASE}. */
    String name();

    void write(String key, byte[] content);

    byte[] read(String key);

    void delete(String key);
}
