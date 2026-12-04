package ai.octryx.capisco.security;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Administrator-named server paths stay below the operator's directory. */
class AllowedDirectoryTest {

    @Test
    void offWithoutConfiguration() {
        var dir = AllowedDirectory.of("", "setting.name");
        assertFalse(dir.enabled());
        var e = assertThrows(IllegalStateException.class, () -> dir.resolve("/tmp/x"));
        assertTrue(e.getMessage().contains("setting.name"));
    }

    @Test
    void systemTreesAndTheRootAreNeverABase() {
        assertFalse(AllowedDirectory.of("/proc", "s").enabled());
        assertFalse(AllowedDirectory.of("/proc/self", "s").enabled());
        assertFalse(AllowedDirectory.of("/", "s").enabled());
    }

    @Test
    void procEnvironIsRefused(@TempDir Path base) {
        var dir = AllowedDirectory.of(base.toString(), "s");
        assertThrows(IllegalArgumentException.class, () -> dir.resolve("/proc/self/environ"));
        assertThrows(IllegalArgumentException.class, () -> dir.resolve("../../../../proc/self/environ"));
    }

    @Test
    void pathsInsideAreAcceptedAbsoluteOrRelative(@TempDir Path base) throws Exception {
        var dir = AllowedDirectory.of(base.toString(), "s");
        Path real = base.toRealPath();
        assertEquals(real.resolve("a/b"), dir.resolve("a/b"));
        assertEquals(real.resolve("token"), dir.resolve(base.resolve("token").toString()));
    }

    @Test
    void aSymbolicLinkCannotLeadOut(@TempDir Path base, @TempDir Path outside) throws Exception {
        Files.writeString(outside.resolve("secret"), "x");
        Files.createSymbolicLink(base.resolve("link"), outside);
        var dir = AllowedDirectory.of(base.toString(), "s");
        assertThrows(IllegalArgumentException.class, () -> dir.resolve("link/secret"));
        assertThrows(IllegalArgumentException.class, () -> dir.resolve(outside.resolve("secret").toString()));
    }
}
