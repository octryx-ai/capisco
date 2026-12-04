package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.connector.ConnectorPolicy;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.security.AllowedDirectory;
import ai.octryx.capisco.staging.model.GitTarget;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Git targets cannot write to arbitrary server folders or clone from addresses the egress policy forbids. */
class GitTargetLocationsTest {

    private static GitTarget target(GitTarget.Kind kind, String location) {
        GitTarget t = new GitTarget();
        t.setKind(kind);
        t.setLocation(location);
        t.setBranch("main");
        return t;
    }

    private static GitService service(String folderBase) {
        return new GitService("build/staging-test", new GitTargetLocations(
                AllowedDirectory.of(folderBase, GitTargetLocations.FOLDER_BASE_SETTING), ConnectorPolicy.open(false)), "", "");
    }

    @Test
    void folderTargetsAreOffWithoutABaseDirectory(@TempDir Path dir) {
        assertThrows(IllegalStateException.class, () -> service("").prepare(target(GitTarget.Kind.FOLDER, dir.toString())));
        assertFalse(Files.exists(dir.resolve(".git")));
    }

    @Test
    void aFolderOutsideTheBaseIsRefused(@TempDir Path base, @TempDir Path elsewhere) {
        var git = service(base.toString());
        assertThrows(IllegalArgumentException.class,
                () -> git.prepare(target(GitTarget.Kind.FOLDER, elsewhere.resolve("repo").toString())));
        assertThrows(IllegalArgumentException.class, () -> git.prepare(target(GitTarget.Kind.FOLDER, "../escape")));
        assertFalse(Files.exists(elsewhere.resolve("repo")));
    }

    @Test
    void aFolderBelowTheBaseWorks(@TempDir Path base) throws Exception {
        Path root = service(base.toString()).prepare(target(GitTarget.Kind.FOLDER, "exports"));
        assertEquals(base.toRealPath().resolve("exports"), root);
    }

    @Test
    void remoteAddressesFollowTheEgressPolicy() {
        var git = service("");
        for (String bad : new String[]{"file:///etc", "/srv/repo.git", "ssh://git@example.com/r.git",
                "git@example.com:r.git", "http://169.254.169.254/latest", "http://localhost:8081/r.git",
                "https://metadata.google.internal/r.git"}) {
            assertThrows(RuntimeException.class, () -> git.prepare(target(GitTarget.Kind.REMOTE, bad)), bad);
        }
        var e = assertThrows(ConnectorException.class,
                () -> git.locations().check(target(GitTarget.Kind.REMOTE, "http://127.0.0.1/r.git")));
        assertEquals("policyDenied", e.code());
    }
}
