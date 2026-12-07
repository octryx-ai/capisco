package ai.octryx.capisco.blob.storage;

import ai.octryx.capisco.blob.BlobSettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.nio.file.Path;
import java.util.List;

/** Picks the storage named by {@code app.attachments.storage}: {@code database} (default) or {@code filesystem}. */
@Configuration
public class BlobStorageConfig {

    private static final List<String> SYSTEM_TREES = List.of("/proc", "/sys", "/dev", "/etc", "/bin", "/sbin",
            "/usr", "/boot");

    @Bean
    public BlobStorage blobStorage(BlobSettings settings, BlobContentRepository contents) {
        return switch (settings.storage()) {
            case "database" -> new DatabaseBlobStorage(contents);
            case "filesystem" -> new FileSystemBlobStorage(directory(settings.path()));
            default -> throw new IllegalStateException("app.attachments.storage must be database or filesystem");
        };
    }

    static Path directory(String configured) {
        if (configured == null || configured.isBlank()) {
            throw new IllegalStateException("app.attachments.path is required for filesystem storage");
        }
        Path path = Path.of(configured).toAbsolutePath().normalize();
        String text = path.toString();
        if (path.getParent() == null || SYSTEM_TREES.stream().anyMatch(t -> text.equals(t) || text.startsWith(t + "/"))) {
            throw new IllegalStateException("app.attachments.path may not be a system directory: " + text);
        }
        return path;
    }
}
