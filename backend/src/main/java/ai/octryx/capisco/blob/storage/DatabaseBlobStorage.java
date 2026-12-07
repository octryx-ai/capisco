package ai.octryx.capisco.blob.storage;

import java.util.NoSuchElementException;

/** Content in the table {@code stored_blob_content}, written in the caller's transaction. */
public class DatabaseBlobStorage implements BlobStorage {

    private final BlobContentRepository contents;

    public DatabaseBlobStorage(BlobContentRepository contents) {
        this.contents = contents;
    }

    @Override
    public String name() {
        return "DATABASE";
    }

    @Override
    public void write(String key, byte[] content) {
        BlobContent row = new BlobContent();
        row.setStorageKey(key);
        row.setContent(content);
        contents.save(row);
    }

    @Override
    public byte[] read(String key) {
        return contents.findById(key).map(BlobContent::getContent).orElseThrow(NoSuchElementException::new);
    }

    @Override
    public void delete(String key) {
        contents.deleteById(key);
    }
}
