package ai.octryx.capisco.staging.controller;

import ai.octryx.capisco.audit.service.AuditTrailService;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.staging.model.GitTarget;
import ai.octryx.capisco.staging.model.StagingBaseline;
import ai.octryx.capisco.staging.repository.GitTargetRepository;
import ai.octryx.capisco.staging.service.GitService;
import ai.octryx.capisco.staging.service.IdLeakCheck;
import ai.octryx.capisco.staging.service.PullGuard;
import ai.octryx.capisco.staging.service.StagingBaselineService;
import ai.octryx.capisco.staging.service.SqlChanges;
import ai.octryx.capisco.staging.service.StagingZip;
import ai.octryx.capisco.staging.service.StagingExportService;
import ai.octryx.capisco.staging.service.StagingImportService;
import ai.octryx.capisco.staging.service.StagingScope;
import ai.octryx.capisco.staging.service.WorkspaceImportPlan;
import ai.octryx.capisco.staging.service.WorkspaceOwnerImport;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.beans.factory.annotation.Value;

import java.io.IOException;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Synchronisation between environments over a repository. The procedure this supports: develop on the test
 * environment, export there, merge onto the production branch with the means of git, import over there.
 */
@RestController
@RequestMapping("/api/staging")
public class StagingController {

    /** Export and import of one workspace: administrators, and the owners of that workspace. */
    private static final String OWNER_OR_ADMIN = "hasRole('ADMIN') or @workspaceAccess.managesKey(#workspace)";

    private final GitTargetRepository targets;
    private final GitService git;
    private final StagingExportService export;
    private final StagingImportService importer;
    private final AuditTrailService audit;
    private final StagingBaselineService baselines;
    private final WorkspaceAccess access;
    private final WorkspaceOwnerImport ownerImport;
    private final ObjectMapper mapper = new ObjectMapper();
    private final String environmentName;

    public StagingController(GitTargetRepository targets, GitService git,
                             StagingExportService export, StagingImportService importer,
                             AuditTrailService audit, StagingBaselineService baselines,
                             WorkspaceAccess access, WorkspaceOwnerImport ownerImport,
                             @Value("${app.staging.environment-name:}") String environmentName) {
        this.access = access;
        this.ownerImport = ownerImport;
        this.environmentName = environmentName;
        this.targets = targets;
        this.git = git;
        this.export = export;
        this.importer = importer;
        this.audit = audit;
        this.baselines = baselines;
    }


    // ---- Export -----------------------------------------------------------

    /** What this environment would export - without touching the repository. */
    @GetMapping("/preview")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> preview() {
        var snapshot = export.collect();
        Map<String, Integer> perFolder = new TreeMap<>();
        for (String path : snapshot.files().keySet()) {
            // Only the manifest lies in the root directory - we name it that way too, instead of inventing a folder
            // "(root)".
            String folder = path.contains("/") ? path.substring(0, path.lastIndexOf('/')) : "manifest";
            perFolder.merge(folder, 1, Integer::sum);
        }
        return Map.of("files", snapshot.files().size(), "byFolder", perFolder,
                "failed", new ArrayList<>(snapshot.failed()),
                "idLeaks", snapshot.idLeaks().stream().map(Object::toString).limit(200).toList());
    }

    /**
     * The snapshot a push would write, as a ZIP - for an environment that has no target it may write to (production
     * reads its configuration, it holds no credentials to write it back). Paths as in the repository: below {@code
     * subdir} (default: the subdir of the environment's own target), manifest included, "local only" left out and no
     * secrets - exactly what a push writes. With applications (names or slugs) or a workspace key only those and
     * what they reference travel, and the manifest covers no kind, so a mirroring import deletes nothing.
     */
    @GetMapping("/export")
    @PreAuthorize(OWNER_OR_ADMIN)
    public ResponseEntity<?> exportZip(@RequestParam(required = false) String subdir,
                                       @RequestParam(defaultValue = "false") boolean allowIdLeaks,
                                       @RequestParam(required = false) List<String> applications,
                                       @RequestParam(required = false) String workspace,
                                       Authentication auth) throws IOException {
        if (!access.isAdmin() && applications != null && !applications.isEmpty())
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error",
                    "A workspace owner exports the whole workspace, not single applications"));
        String prefix = GitService.normalizeSubdir(subdir != null ? subdir : environmentSubdir());
        var snapshot = export.collect();
        StagingScope.Request scope = new StagingScope.Request(applications == null ? Set.of()
                : applications.stream().map(String::trim).filter(a -> !a.isEmpty())
                        .collect(Collectors.toCollection(TreeSet::new)), workspace);
        if (!scope.isEmpty()) {
            try {
                snapshot = new StagingExportService.Export(StagingScope.select(snapshot.files(), scope), snapshot.failed());
            } catch (IllegalArgumentException unknown) {
                return ResponseEntity.badRequest().body(Map.of("error", unknown.getMessage()));
            }
        }
        if (!snapshot.idLeaks().isEmpty() && !allowIdLeaks) return idLeakRefusal(snapshot.idLeaks());
        LocalDateTime now = LocalDateTime.now();
        Map<String, Object> report = new LinkedHashMap<>();
        report.put("environment", environment());
        report.put("exportedAt", now.toString());
        report.put("exportedBy", auth != null ? auth.getName() : null);
        report.put("prefix", prefix);
        report.put("files", snapshot.files().size());
        report.put("failed", new ArrayList<>(snapshot.failed()));
        if (!scope.isEmpty()) report.put("scope", Map.of("applications", scope.applications(),
                "workspace", workspace == null ? "" : workspace));
        byte[] zip = StagingZip.write(snapshot.files(), prefix, mapper.writeValueAsString(report));
        String failed = String.join(",", snapshot.failed());
        String name = "capisco-" + environment().replaceAll("[^A-Za-z0-9._-]", "_") + "-"
                + now.format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmm")) + ".zip";
        audit.writeAuditEntry("STAGING_EXPORT", "STAGING", name,
                snapshot.files().size() + " files, sha256 " + PullGuard.sha256(zip)
                        + (failed.isEmpty() ? "" : ", failed: " + failed),
                failed.isEmpty() ? "SUCCESS" : "PARTIAL",
                null, null, null, null, auth != null ? auth.getName() : null, null);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/zip"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + "\"")
                .header("X-Staging-Export-Files", String.valueOf(snapshot.files().size()))
                .header("X-Staging-Export-Failed", failed)
                .header(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS,
                        "Content-Disposition, X-Staging-Export-Files, X-Staging-Export-Failed")
                .body(zip);
    }

    private String environmentSubdir() {
        return targets.findAll().stream().filter(GitTarget::isManaged)
                .map(GitTarget::getSubdir).filter(Objects::nonNull).findFirst().orElse("capisco");
    }

    @PostMapping("/targets/{id}/push")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> exportBundle(@PathVariable Long id,
                                        @RequestBody(required = false) Map<String, Object> body,
                                        Authentication auth) {
        var found = targets.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        GitTarget target = found.get();
        if (target.isManaged()) {
            return managedIsReadOnly();
        }
        String commitMessage = body != null && body.get("message") instanceof String s && !s.isBlank()
                ? s : "Configuration from " + environment();
        try {
            var snapshot = export.collect();
            boolean allow = body != null && Boolean.TRUE.equals(body.get("allowIdLeaks"));
            if (!snapshot.idLeaks().isEmpty() && !allow) return idLeakRefusal(snapshot.idLeaks());
            Path root = git.prepare(target);
            Map<String, String> files = snapshot.files();
            // A failed kind counts as exported neither in the repository nor in the manifest - otherwise a read error
            // here would turn into a deletion in the next environment.
            String entry = git.writeAndCommit(target, root, files,
                    snapshot.failed(), commitMessage);
            if (entry != null) {
                target.setLastCommit(entry);
                target.setLastSyncAt(LocalDateTime.now());
                targets.save(target);
                audit.writeAuditEntry("STAGING_PUSH", "GIT_TARGET", String.valueOf(id),
                        files.size() + " files, entry " + entry
                                + (snapshot.failed().isEmpty() ? ""
                                        : ", failed: " + String.join(", ", snapshot.failed())),
                        snapshot.failed().isEmpty() ? "SUCCESS" : "PARTIAL",
                        null, null, null, null, auth != null ? auth.getName() : null, null);
            }
            return ResponseEntity.ok(Map.of(
                    "files", files.size(),
                    "commit", entry == null ? "" : entry,
                    "changed", entry != null,
                    "failed", new ArrayList<>(snapshot.failed())));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(e.getMessage())));
        }
    }

    /**
     * What this environment still needs in order to work. After a synchronisation that is the actual work: a data
     * source is created but without an address; a variable is registered but without a value.
     */
    @GetMapping("/needs-attention")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> openValues() {
        return importer.openValues();
    }

    // ---- Import -----------------------------------------------------------

    /** What an import WOULD change. Without a preview something like this is never used. */
    @GetMapping("/targets/{id}/diff")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> compare(@PathVariable Long id,
                                       @RequestParam(defaultValue = "true") boolean mirror) {
        var found = targets.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        try {
            Path root = git.prepare(found.get());
            git.reset(found.get(), root);
            var files = git.read(found.get(), root);
            return ResponseEntity.ok(differences(files, mirror, request(null, null, export.collect().files())));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(e.getMessage())));
        }
    }

    @PostMapping("/targets/{id}/pull")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> importBundle(@PathVariable Long id,
                                        @RequestParam(defaultValue = "true") boolean mirror,
                                        @RequestParam(defaultValue = "true") boolean publish,
                                        @RequestParam(defaultValue = "false") boolean force,
                                        Authentication auth) {
        var found = targets.findById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        try {
            Path root = git.prepare(found.get());
            git.reset(found.get(), root);
            var files = git.read(found.get(), root);
            return apply(files, mirror, publish, force, auth, "STAGING_PULL", "GIT_TARGET", String.valueOf(id), "",
                    null, null, List.of());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(e.getMessage())));
        }
    }

    // ---- Import from a ZIP ------------------------------------------------

    /**
     * Step one of an import from a ZIP (an export of another environment): what it would change - the same answer as
     * the diff of a pull, plus the changed SQL as text and the local changes it would overwrite. Nothing is stored;
     * step two sends the same file again.
     */
    @PostMapping(value = "/import/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(OWNER_OR_ADMIN)
    public ResponseEntity<?> importPreview(@RequestParam("file") MultipartFile file,
                                           @RequestParam(defaultValue = "false") boolean mirror,
                                           @RequestParam(required = false) String subdir,
                                           @RequestParam(required = false) String workspace,
                                           @RequestParam(required = false) String decisions) {
        try {
            byte[] bytes = file.getBytes();
            List<String> leftOut = new ArrayList<>();
            var files = ownerFiles(StagingZip.read(bytes, zipPrefix(subdir), export.knownTopFolders()), mirror,
                    workspace, leftOut);
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("fileName", file.getOriginalFilename());
            out.put("sha256", PullGuard.sha256(bytes));
            Map<String, String> current = export.collect().files();
            out.putAll(differences(files, mirror, request(workspace, decisions, current)));
            out.put("sqlChanges", SqlChanges.between(current, files));
            var baseline = baselines.current();
            List<String> conflicts = PullGuard.conflicts(baselines.hashes(baseline),
                    PullGuard.hashes(current), PullGuard.hashes(files), mirror);
            out.put("baselineAt", baseline.map(StagingBaseline::getTakenAt).orElse(null));
            out.put("conflicts", conflicts.size() > 200 ? conflicts.subList(0, 200) : conflicts);
            out.put("conflictCount", conflicts.size());
            out.put("leftOut", leftOut);
            return ResponseEntity.ok(out);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(e.getMessage())));
        }
    }

    /** Step two: the same as a pull, with the ZIP as the source instead of git. */
    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(OWNER_OR_ADMIN)
    public ResponseEntity<?> importZip(@RequestParam("file") MultipartFile file,
                                       @RequestParam(defaultValue = "false") boolean mirror,
                                       @RequestParam(defaultValue = "true") boolean publish,
                                       @RequestParam(defaultValue = "false") boolean force,
                                       @RequestParam(required = false) String subdir,
                                       @RequestParam(required = false) String workspace,
                                       @RequestParam(required = false) String decisions,
                                       Authentication auth) {
        String name = String.valueOf(file.getOriginalFilename());
        try {
            byte[] bytes = file.getBytes();
            String hash = PullGuard.sha256(bytes);
            Map<String, String> files;
            List<String> leftOut = new ArrayList<>();
            try {
                files = ownerFiles(StagingZip.read(bytes, zipPrefix(subdir), export.knownTopFolders()), mirror,
                        workspace, leftOut);
            } catch (IllegalArgumentException e) {
                audit.writeAuditEntry("STAGING_IMPORT", "STAGING", name,
                        "rejected: " + e.getMessage() + ", sha256 " + hash,
                        "FAILURE", null, null, null, null, auth != null ? auth.getName() : null, null);
                throw e;
            }
            return apply(files, mirror, publish, force, auth, "STAGING_IMPORT", "STAGING", name,
                    "File " + name + ", sha256 " + hash + ", ", workspace, decisions, leftOut);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(e.getMessage())));
        }
    }

    /** An owner who is not an administrator imports only what belongs to the workspace, and never mirrors. */
    private Map<String, String> ownerFiles(Map<String, String> files, boolean mirror, String workspace,
                                           List<String> leftOut) {
        if (access.isAdmin()) return files;
        if (mirror) throw new IllegalArgumentException("A workspace owner imports without mirroring");
        return ownerImport.restrict(files, workspace, leftOut);
    }

    private String zipPrefix(String subdir) {
        return GitService.normalizeSubdir(subdir != null ? subdir : environmentSubdir());
    }

    /** The workspace wishes of an import: target key and per-file decisions on Global conflicts (JSON object). */
    @SuppressWarnings("unchecked")
    private WorkspaceImportPlan.Request request(String workspace, String decisions, Map<String, String> current) {
        Map<String, String> decided = new LinkedHashMap<>();
        if (decisions != null && !decisions.isBlank()) {
            try {
                ((Map<String, Object>) new com.fasterxml.jackson.databind.ObjectMapper().readValue(decisions, Map.class))
                        .forEach((path, decision) -> decided.put(path, String.valueOf(decision)));
            } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
                throw new IllegalArgumentException("decisions: a JSON object of file path -> KEEP, OVERWRITE or COPY");
            }
        }
        return new WorkspaceImportPlan.Request(workspace, decided, access.isAdmin(), current);
    }

    private Map<String, Object> differences(Map<String, String> files, boolean mirror,
                                            WorkspaceImportPlan.Request request) {
        var differences = importer.compare(files, mirror, request);
        List<Map<String, Object>> allEntries = new ArrayList<>();
        for (var u : differences) {
            Map<String, Object> z = new LinkedHashMap<>();
            z.put("kind", u.kind());
            z.put("id", u.identifier());
            z.put("name", u.name() == null ? "" : u.name());
            z.put("verdict", u.verdict());
            z.put("fields", u.fields());
            z.put("note", u.hint() == null ? "" : u.hint());
            z.put("noteValue", u.hintValue() == null ? "" : u.hintValue());
            allEntries.add(z);
        }
        // Summary on top: with nearly a thousand objects one wants to see the NUMBER per verdict first, not a
        // thousand lines.
        Map<String, Integer> byVerdict = new TreeMap<>();
        for (var u : differences) byVerdict.merge(u.verdict(), 1, Integer::sum);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("files", files.size());
        out.put("items", allEntries);
        out.put("summary", byVerdict);
        return out;
    }

    /**
     * Pull and ZIP import alike: guard, import, clean up, new baseline, audit. Work done here since the last pull or
     * import (say: pages tuned on production data) must not vanish under one that was meant for something else.
     */
    private ResponseEntity<?> apply(Map<String, String> files, boolean mirror, boolean publish, boolean force,
                                    Authentication auth, String action, String entityType, String entityId,
                                    String detailPrefix, String workspace, String decisions,
                                    List<String> leftOut) throws IOException {
        var baseline = baselines.current();
        Map<String, String> current = export.collect().files();
        WorkspaceImportPlan.Request request = request(workspace, decisions, current);
        List<String> conflicts = PullGuard.conflicts(
                baselines.hashes(baseline),
                PullGuard.hashes(current), PullGuard.hashes(files), mirror);
        if (!conflicts.isEmpty() && !force) {
            Map<String, Object> refusal = new LinkedHashMap<>();
            refusal.put("error", baseline.isPresent()
                    ? conflicts.size() + " object(s) were changed here since the last pull/import"
                            + " and would be overwritten. Export them first (GET /api/staging/export)"
                            + " or repeat with force=true."
                    : "No pull or import has been recorded here yet, so local changes cannot be told"
                            + " apart from new ones. " + conflicts.size()
                            + " object(s) would change. Check the diff, then repeat with force=true.");
            refusal.put("baselineAt", baseline.map(StagingBaseline::getTakenAt).orElse(null));
            refusal.put("conflicts", conflicts.size() > 200 ? conflicts.subList(0, 200) : conflicts);
            refusal.put("conflictCount", conflicts.size());
            return ResponseEntity.status(HttpStatus.CONFLICT).body(refusal);
        }
        var result = new LinkedHashMap<>(importer.applyBundle(
                files, auth != null ? auth.getName() : "system", mirror, publish, request));
        // Clean up only AFTER the import and outside its transaction - an object that is still in use must not tear
        // the whole import down with it. An import into one workspace never deletes what other workspaces own.
        if (mirror && !importer.scopedToWorkspace(files, request)) {
            var cleanedUp = importer.cleanUp(files);
            result.put("deleted", cleanedUp.get("deleted"));
            List<String> hints = new ArrayList<>();
            Object before = result.get("notes");
            if (before instanceof List<?> l) l.forEach(x -> hints.add(String.valueOf(x)));
            Object extra = cleanedUp.get("notes");
            if (extra instanceof List<?> l) l.forEach(x -> hints.add(String.valueOf(x)));
            result.put("notes", hints);
        } else {
            result.put("deleted", 0);
        }
        baselines.take();
        if (!conflicts.isEmpty()) result.put("overwritten", conflicts);
        result.put("leftOut", leftOut);
        audit.writeAuditEntry(action, entityType, entityId,
                detailPrefix
                        + (!conflicts.isEmpty() ? "FORCE, " + conflicts.size() + " local changes overwritten, " : "")
                        + (mirror ? "mirrored" : "merged") + ": created " + result.get("created")
                        + ", updated " + result.get("updated")
                        + ", removed " + result.get("deleted")
                        + ", skipped " + result.get("skipped")
                        + (publish ? ", published" : ", as a draft"),
                "SUCCESS", null, null, null, null, auth != null ? auth.getName() : null, null);
        return ResponseEntity.ok(result);
    }

    /**
     * An export that would name objects by this database's ids is refused: in another environment those numbers point
     * at other rows. The objects are named, so they can be fixed; allowIdLeaks=true exports anyway.
     */
    private static ResponseEntity<Map<String, Object>> idLeakRefusal(List<IdLeakCheck.Leak> leaks) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", leaks.size() + " reference(s) by local database id - in another environment they would "
                + "point at other objects. Fix them (they have no stable target here) or export with allowIdLeaks=true.");
        body.put("idLeaks", leaks.stream().map(Object::toString).limit(200).toList());
        body.put("idLeakCount", leaks.size());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(body);
    }

    private String environment() {
        if (environmentName != null && !environmentName.isBlank()) return environmentName;
        String h = System.getenv("HOSTNAME");
        return h != null && !h.isBlank() ? h : "Capisco";
    }

    static ResponseEntity<Map<String, String>> managedIsReadOnly() {
        return ResponseEntity.status(org.springframework.http.HttpStatus.CONFLICT).body(Map.of("error",
                "This target is defined by the environment (APP_STAGING_GIT_*): read-only, "
                        + "not editable, nothing is pushed to it"));
    }
}
