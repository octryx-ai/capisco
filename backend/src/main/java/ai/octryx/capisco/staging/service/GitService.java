package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.connector.ConnectorRegistry;
import ai.octryx.capisco.security.AllowedDirectory;
import ai.octryx.capisco.staging.model.GitTarget;
import org.eclipse.jgit.api.Git;
import org.eclipse.jgit.api.ResetCommand;
import org.eclipse.jgit.lib.PersonIdent;
import org.eclipse.jgit.lib.StoredConfig;
import org.eclipse.jgit.revwalk.RevCommit;
import org.eclipse.jgit.transport.UsernamePasswordCredentialsProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.stream.Stream;

/**
 * Dealing with the repository: fetch, write, commit, push. A folder target and a remote target are treated the same:
 * both are a working directory with a git inside.
 */
@Service
public class GitService {

    private static final Logger logger = LoggerFactory.getLogger(GitService.class);

    private final String workingBase;
    private final GitTargetLocations locations;
    /** Credentials of the environment-managed target, read on use and never stored. */
    private final String managedUsername;
    private final String managedPassword;

    @Autowired
    public GitService(@Value("${app.staging.workdir:./staging-work}") String workingBase,
                      @Value("${app.staging.folder-base:}") String folderBase,
                      @Value("${app.staging.git.username:}") String managedUsername,
                      @Value("${app.staging.git.password:}") String managedPassword,
                      ConnectorRegistry connectors) {
        this(workingBase, new GitTargetLocations(
                AllowedDirectory.of(folderBase, GitTargetLocations.FOLDER_BASE_SETTING), connectors.policy()),
                managedUsername, managedPassword);
    }

    public GitService(String workingBase, GitTargetLocations locations, String managedUsername, String managedPassword) {
        this.workingBase = workingBase;
        this.locations = locations;
        this.managedUsername = managedUsername;
        this.managedPassword = managedPassword;
    }

    /** The location rules, also checked when a target is saved. */
    public GitTargetLocations locations() {
        return locations;
    }

    /** The working directory of a target, ready for reading and writing. */
    public Path prepare(GitTarget target) throws Exception {
        if (target.getKind() == GitTarget.Kind.FOLDER) {
            Path folder = locations.folder(target);
            Files.createDirectories(folder);
            if (!Files.exists(folder.resolve(".git"))) {
                Git.init().setDirectory(folder.toFile()).setInitialBranch(target.getBranch()).call().close();
                logger.info("New repository created: {}", folder);
            }
            return folder;
        }

        String address = locations.remote(target).toString();
        Path work = Paths.get(workingBase, "target-" + target.getId());
        if (target.isManaged()) {
            // Read-only and possibly large: a fresh shallow clone each time, so nothing local can diverge.
            deleteRecursively(work);
            logger.info("Fetching repository (shallow): {} [{}]", address, target.getBranch());
            cloneWithoutRedirects(target, address, work, true);
            return work;
        }
        if (!Files.exists(work.resolve(".git"))) {
            logger.info("Fetching repository: {}", address);
            cloneWithoutRedirects(target, address, work, false);
        } else {
            try (Git git = Git.open(work.toFile())) {
                refuseRedirects(git.getRepository().getConfig(), address);
                var fetch = git.pull().setRemote("origin").setRemoteBranchName(target.getBranch());
                access(target).ifPresent(fetch::setCredentialsProvider);
                fetch.call();
            }
        }
        return work;
    }

    /**
     * A clone whose repository refuses HTTP redirects before the first request, so the checked host is the only one
     * contacted.
     */
    private void cloneWithoutRedirects(GitTarget target, String address, Path work, boolean shallow) throws Exception {
        String branch = target.getBranch();
        Files.createDirectories(work);
        try (Git git = Git.init().setDirectory(work.toFile()).setInitialBranch(branch).call()) {
            StoredConfig config = git.getRepository().getConfig();
            config.setString("remote", "origin", "fetch", "+refs/heads/" + branch + ":refs/remotes/origin/" + branch);
            config.setString("branch", branch, "remote", "origin");
            config.setString("branch", branch, "merge", "refs/heads/" + branch);
            refuseRedirects(config, address);
            var fetch = git.fetch().setRemote("origin");
            if (shallow) fetch.setDepth(1);
            access(target).ifPresent(fetch::setCredentialsProvider);
            fetch.call();
            git.branchCreate().setName(branch).setStartPoint("refs/remotes/origin/" + branch).call();
            git.reset().setMode(ResetCommand.ResetType.HARD).setRef("refs/heads/" + branch).call();
        }
    }

    /** Pins the checked address as origin and switches redirects off. */
    private static void refuseRedirects(StoredConfig config, String address) throws IOException {
        config.setString("remote", "origin", "url", address);
        config.setString("http", null, "followRedirects", "false");
        config.save();
    }

    /**
     * The folder of the repository that belongs to this target: the subdir, or the whole working directory.
     * Everything this service reads, writes or deletes stays below it - other tools' folders in a shared repository
     * are never touched.
     */
    public static Path content(GitTarget target, Path root) {
        String sub = normalizeSubdir(target.getSubdir());
        return sub.isEmpty() ? root : root.resolve(sub);
    }

    /** "", or a relative path of plain segments ("capisco", "apps/capisco"). */
    public static String normalizeSubdir(String raw) {
        if (raw == null) {
            return "";
        }
        String s = raw.trim().replace('\\', '/');
        while (s.startsWith("/")) s = s.substring(1);
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        if (s.isEmpty()) {
            return "";
        }
        if (!s.matches("[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)*") || s.contains("..")) {
            throw new IllegalArgumentException("Invalid subdir: " + raw);
        }
        return s;
    }

    /** Read the target's files (below its subdir, without .git), keyed relative to it. */
    public Map<String, String> read(GitTarget target, Path root) throws IOException {
        return read(content(target, root));
    }

    /** Read all files below a folder (without .git). */
    public Map<String, String> read(Path root) throws IOException {
        Map<String, String> files = new TreeMap<>();
        if (!Files.exists(root)) {
            return files;
        }
        try (Stream<Path> allEntries = Files.walk(root)) {
            for (Path p : allEntries.filter(Files::isRegularFile).toList()) {
                String rel = root.relativize(p).toString().replace('\\', '/');
                if (rel.startsWith(".git/")) {
                    continue;
                }
                files.put(rel, Files.readString(p, StandardCharsets.UTF_8));
            }
        }
        return files;
    }

    /**
     * Write files and commit. What lies in the repository and no longer occurs in the export is deleted - otherwise
     * deleted pages would stay there forever and would come back on the next import.
     */
    public String writeAndCommit(GitTarget target, Path root,
                                            Map<String, String> files, Set<String> incomplete,
                                            String message) throws Exception {
        if (target.isManaged()) {
            throw new IllegalStateException("The environment-managed target is read-only");
        }
        // Only below the subdir: in a shared repository the rest is not ours.
        Path base = content(target, root);
        String pattern = normalizeSubdir(target.getSubdir()).isEmpty() ? "." : normalizeSubdir(target.getSubdir());
        Map<String, String> present = read(base);
        for (String path : present.keySet()) {
            if (files.containsKey(path)) {
                continue;
            }
            if (incomplete.contains(StagingExportService.folderOf(path))) {
                logger.info("'{}' stays - the export of this kind failed", path);
                continue;
            }
            Files.deleteIfExists(base.resolve(path));
        }
        for (var e : files.entrySet()) {
            Path file = base.resolve(e.getKey());
            Files.createDirectories(file.getParent());
            Files.writeString(file, e.getValue(), StandardCharsets.UTF_8);
        }

        try (Git git = Git.open(root.toFile())) {
            git.add().addFilepattern(pattern).call();
            // Record deletions too - "add" alone does not see them.
            git.add().addFilepattern(pattern).setUpdate(true).call();
            // Commit only what is staged under our folder - never someone's unrelated changes in a shared working
            // copy.
            if (git.status().addPath(pattern).call().getUncommittedChanges().isEmpty()) {
                logger.info("Nothing to transfer - the environment matches the repository");
                return null;
            }
            PersonIdent who = new PersonIdent(
                    target.getAuthorName() != null ? target.getAuthorName() : "Capisco",
                    target.getAuthorEmail() != null ? target.getAuthorEmail() : "noreply@capisco.local");
            var commit = git.commit().setMessage(message).setAuthor(who).setCommitter(who);
            if (!".".equals(pattern)) {
                commit.setOnly(pattern);
            }
            RevCommit entry = commit.call();

            if (target.getKind() == GitTarget.Kind.REMOTE) {
                refuseRedirects(git.getRepository().getConfig(), locations.remote(target).toString());
                var pushCommand = git.push().setRemote("origin");
                access(target).ifPresent(pushCommand::setCredentialsProvider);
                pushCommand.call();
            }
            return entry.getName();
        }
    }

    /**
     * Discard local changes - before the import, so that reading is clean. With a subdir only that folder is
     * restored: a hard reset of the whole working copy would throw away other people's uncommitted work in a shared
     * checkout.
     */
    public void reset(GitTarget target, Path root) throws Exception {
        String sub = normalizeSubdir(target.getSubdir());
        try (Git git = Git.open(root.toFile())) {
            if (sub.isEmpty()) {
                git.reset().setMode(ResetCommand.ResetType.HARD).call();
            } else {
                git.reset().addPath(sub).call();
                git.checkout().addPath(sub).call();
                Set<String> untracked = git.status().addPath(sub).call().getUntracked();
                if (!untracked.isEmpty()) {
                    git.clean().setPaths(untracked).call();
                }
            }
        }
    }

    private Optional<UsernamePasswordCredentialsProvider> access(GitTarget target) {
        if (target.isManaged()) {
            if (managedPassword == null || managedPassword.isBlank()) {
                return Optional.empty();
            }
            String user = managedUsername != null && !managedUsername.isBlank() ? managedUsername : "token";
            return Optional.of(new UsernamePasswordCredentialsProvider(user, managedPassword));
        }
        if (target.getSecret() == null || target.getSecret().isBlank()) {
            return Optional.empty();
        }
        String user = target.getUsername() != null ? target.getUsername() : "token";
        return Optional.of(new UsernamePasswordCredentialsProvider(user, target.getSecret()));
    }

    private static void deleteRecursively(Path dir) throws IOException {
        if (!Files.exists(dir)) {
            return;
        }
        try (Stream<Path> allEntries = Files.walk(dir)) {
            for (Path p : allEntries.sorted(java.util.Comparator.reverseOrder()).toList()) {
                Files.deleteIfExists(p);
            }
        }
    }
}
