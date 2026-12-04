package ai.octryx.capisco.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.util.List;

/**
 * The one server directory, set by the operator, below which an administrator-configured path may point. Without a
 * configured directory the feature is off, and system trees such as /proc are never accepted.
 */
public final class AllowedDirectory {

    private static final Logger log = LoggerFactory.getLogger(AllowedDirectory.class);
    private static final List<Path> SYSTEM_TREES = List.of(Path.of("/proc"), Path.of("/sys"), Path.of("/dev"));

    private final Path root;
    private final String setting;

    private AllowedDirectory(Path root, String setting) {
        this.root = root;
        this.setting = setting;
    }

    /** The configured directory, or an off switch when the value is blank or names a system tree. */
    public static AllowedDirectory of(String configured, String setting) {
        if (configured == null || configured.isBlank()) return new AllowedDirectory(null, setting);
        try {
            Path root = real(Path.of(configured.trim()).toAbsolutePath().normalize());
            if (systemTree(root) || root.getParent() == null) {
                log.error("{} may not name a system directory - the feature stays off", setting);
                return new AllowedDirectory(null, setting);
            }
            return new AllowedDirectory(root, setting);
        } catch (IOException | InvalidPathException e) {
            log.error("{} is not a usable directory - the feature stays off", setting);
            return new AllowedDirectory(null, setting);
        }
    }

    public boolean enabled() {
        return root != null;
    }

    /**
     * The location (absolute, or relative to the directory) with symbolic links resolved. Throws
     * IllegalArgumentException when it lies outside the directory, IllegalStateException when the feature is off.
     */
    public Path resolve(String location) {
        if (root == null) throw new IllegalStateException("Server paths are off: the operator has not set " + setting);
        if (location == null || location.isBlank()) throw new IllegalArgumentException("No path given");
        Path path;
        try {
            Path given = Path.of(location.trim());
            path = real((given.isAbsolute() ? given : root.resolve(given)).toAbsolutePath().normalize());
        } catch (IOException | InvalidPathException e) {
            throw new IllegalArgumentException("The path is not usable");
        }
        if (!path.startsWith(root) || systemTree(path)) {
            throw new IllegalArgumentException("The path must lie below the directory set in " + setting);
        }
        return path;
    }

    /** Resolves links on the longest existing prefix, so a link cannot lead out of the directory. */
    private static Path real(Path normalized) throws IOException {
        Path existing = normalized;
        while (existing != null && !Files.exists(existing)) existing = existing.getParent();
        if (existing == null) return normalized;
        return existing.toRealPath().resolve(existing.relativize(normalized)).normalize();
    }

    private static boolean systemTree(Path path) {
        return SYSTEM_TREES.stream().anyMatch(path::startsWith);
    }
}
