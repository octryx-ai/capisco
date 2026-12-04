package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.connector.ConnectorPolicy;
import ai.octryx.capisco.security.AllowedDirectory;
import ai.octryx.capisco.staging.model.GitTarget;
import org.eclipse.jgit.api.Git;
import org.eclipse.jgit.revwalk.RevCommit;
import org.eclipse.jgit.treewalk.TreeWalk;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The staging repository may be shared with other tools (pipeline definitions, NiFi...). An export must stay inside
 * its subdir - never write, delete or commit anything else.
 */
class GitServiceSubdirTest {

    private final GitService git = new GitService("build/staging-test", new GitTargetLocations(
            AllowedDirectory.of(System.getProperty("java.io.tmpdir"), "test"), ConnectorPolicy.open(false)), "", "");

    private GitTarget target(Path repo) {
        GitTarget t = new GitTarget();
        t.setKind(GitTarget.Kind.FOLDER);
        t.setLocation(repo.toString());
        t.setBranch("master");
        t.setSubdir("capisco");
        return t;
    }

    @Test
    @DisplayName("Push writes and deletes only below the subdir; foreign files stay")
    void pushStaysInSubdir(@TempDir Path repo) throws Exception {
        try (Git g = Git.init().setDirectory(repo.toFile()).setInitialBranch("master").call()) {
            Files.createDirectories(repo.resolve("dags"));
            Files.writeString(repo.resolve("dags/etl.py"), "print('etl')");
            Files.writeString(repo.resolve("README.md"), "shared repo");
            g.add().addFilepattern(".").call();
            g.commit().setMessage("foreign content").setAuthor("t", "t@t").setCommitter("t", "t@t").call();
        }
        GitTarget t = target(repo);
        Path root = git.prepare(t);

        git.writeAndCommit(t, root, Map.of("manifest.json", "{}", "pages/a.json", "{\"a\":1}"), Set.of(), "export 1");
        assertTrue(Files.exists(repo.resolve("capisco/pages/a.json")));

        // A foreign change already staged in the same working copy...
        Files.writeString(repo.resolve("dags/etl.py"), "print('changed by someone else')");
        try (Git g = Git.open(repo.toFile())) {
            g.add().addFilepattern("dags/etl.py").call();
        }
        // ...and an export that no longer contains pages/a.json.
        git.writeAndCommit(t, root, Map.of("manifest.json", "{\"v\":2}"), Set.of(), "export 2");

        assertFalse(Files.exists(repo.resolve("capisco/pages/a.json")), "deleted inside the subdir");
        assertTrue(Files.exists(repo.resolve("dags/etl.py")), "foreign file not deleted");
        assertTrue(Files.exists(repo.resolve("README.md")), "foreign file not deleted");

        try (Git g = Git.open(repo.toFile())) {
            RevCommit last = g.log().setMaxCount(1).call().iterator().next();
            Set<String> inCommit = filesOf(g, last);
            assertTrue(inCommit.contains("dags/etl.py"));
            assertEquals("print('etl')", read(g, last, "dags/etl.py"),
                    "the foreign staged change must not be committed by the export");
            assertFalse(g.status().call().getChanged().isEmpty(), "the foreign change is still staged, untouched");
        }
    }

    @Test
    @DisplayName("Pull reads only the subdir, keyed relative to it")
    void readOnlySubdir(@TempDir Path repo) throws Exception {
        Files.createDirectories(repo.resolve("capisco/pages"));
        Files.createDirectories(repo.resolve("dags"));
        Files.writeString(repo.resolve("capisco/pages/a.json"), "{}");
        Files.writeString(repo.resolve("dags/etl.py"), "x");
        Map<String, String> files = git.read(target(repo), repo);
        assertEquals(Set.of("pages/a.json"), files.keySet());
    }

    @Test
    @DisplayName("Reset before an import restores only the subdir; foreign uncommitted work survives")
    void resetStaysInSubdir(@TempDir Path repo) throws Exception {
        try (Git g = Git.init().setDirectory(repo.toFile()).setInitialBranch("master").call()) {
            Files.createDirectories(repo.resolve("capisco"));
            Files.createDirectories(repo.resolve("dags"));
            Files.writeString(repo.resolve("capisco/manifest.json"), "{}");
            Files.writeString(repo.resolve("dags/etl.py"), "v1");
            g.add().addFilepattern(".").call();
            g.commit().setMessage("base").setAuthor("t", "t@t").setCommitter("t", "t@t").call();
        }
        Files.writeString(repo.resolve("capisco/manifest.json"), "{\"dirty\":true}");
        Files.writeString(repo.resolve("capisco/stray.json"), "{}");
        Files.writeString(repo.resolve("dags/etl.py"), "someone's unsaved work");
        Files.writeString(repo.resolve("dags/new.py"), "untracked foreign file");

        git.reset(target(repo), repo);

        assertEquals("{}", Files.readString(repo.resolve("capisco/manifest.json")));
        assertFalse(Files.exists(repo.resolve("capisco/stray.json")));
        assertEquals("someone's unsaved work", Files.readString(repo.resolve("dags/etl.py")));
        assertTrue(Files.exists(repo.resolve("dags/new.py")));
    }

    @Test
    @DisplayName("A subdir cannot climb out of the repository")
    void subdirValidation() {
        assertEquals("", GitService.normalizeSubdir(" / "));
        assertEquals("capisco", GitService.normalizeSubdir("/capisco/"));
        assertThrows(IllegalArgumentException.class, () -> GitService.normalizeSubdir("../etc"));
        assertThrows(IllegalArgumentException.class, () -> GitService.normalizeSubdir("capisco/../dags"));
    }

    @Test
    @DisplayName("The environment-managed target is read-only")
    void managedIsReadOnly(@TempDir Path repo) {
        GitTarget t = target(repo);
        t.setManaged(true);
        assertThrows(IllegalStateException.class,
                () -> git.writeAndCommit(t, repo, Map.of("a", "b"), Set.of(), "x"));
    }

    private static Set<String> filesOf(Git g, RevCommit commit) throws Exception {
        Set<String> out = new HashSet<>();
        try (TreeWalk walk = new TreeWalk(g.getRepository())) {
            walk.addTree(commit.getTree());
            walk.setRecursive(true);
            while (walk.next()) out.add(walk.getPathString());
        }
        return out;
    }

    private static String read(Git g, RevCommit commit, String path) throws Exception {
        try (TreeWalk walk = TreeWalk.forPath(g.getRepository(), path, commit.getTree())) {
            return new String(g.getRepository().open(walk.getObjectId(0)).getBytes());
        }
    }
}
