package ai.octryx.capisco.blob.storage;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class BlobStorageConfigTest {

    @Test
    @DisplayName("The storage directory must be configured and may not be a system tree")
    void storageDirectory() {
        for (String bad : new String[]{"", "/", "/etc/capisco", "/proc/self"}) {
            assertThrows(IllegalStateException.class, () -> BlobStorageConfig.directory(bad), bad);
        }
        assertEquals(Path.of("/var/lib/capisco/files"), BlobStorageConfig.directory("/var/lib/capisco/files"));
    }
}
