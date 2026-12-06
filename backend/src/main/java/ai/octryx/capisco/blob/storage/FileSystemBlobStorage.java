package ai.octryx.capisco.blob.storage;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.regex.Pattern;

/** Content as files below one directory, two levels deep by key; keys outside the expected form are refused. */
public class FileSystemBlobStorage implements BlobStorage {

    private static final Pattern KEY = Pattern.compile("[a-f0-9]{32}");

    private final Path root;

    public FileSystemBlobStorage(Path root) {
        this.root = root.toAbsolutePath().normalize();
    }

    @Override
    public String name() {
        return "FILESYSTEM";
    }

    @Override
    public void write(String key, byte[] content) {
        Path target = pathOf(key);
        try {
            Files.createDirectories(target.getParent());
            Path temp = Files.createTempFile(target.getParent(), key, ".part");
            Files.write(temp, content);
            Files.move(temp, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new UncheckedIOException("The file could not be stored", e);
        }
    }

    @Override
    public byte[] read(String key) {
        try {
            return Files.readAllBytes(pathOf(key));
        } catch (IOException e) {
            throw new UncheckedIOException("The file could not be read", e);
        }
    }

    @Override
    public void delete(String key) {
        try {
            Files.deleteIfExists(pathOf(key));
        } catch (IOException e) {
            throw new UncheckedIOException("The file could not be deleted", e);
        }
    }

    Path pathOf(String key) {
        if (key == null || !KEY.matcher(key).matches()) throw new IllegalArgumentException("Invalid storage key");
        Path path = root.resolve(key.substring(0, 2)).resolve(key).normalize();
        if (!path.startsWith(root)) throw new IllegalArgumentException("Invalid storage key");
        return path;
    }
}
