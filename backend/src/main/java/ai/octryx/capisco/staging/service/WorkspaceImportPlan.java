package ai.octryx.capisco.staging.service;

import java.util.List;
import java.util.Map;

/**
 * What an import into one workspace will do before it runs: the target, the files as they will be played in (uuids
 * of other workspaces' objects replaced, kept Global objects left out), the owner scope and the Global conflicts.
 */
public record WorkspaceImportPlan(Long workspaceId, String workspaceKey, boolean createsWorkspace,
                                  Map<String, String> files, ImportOwnerScope scope,
                                  List<GlobalConflict> conflicts, List<String> notes) {

    /** A Global object the bundle carries differently from here while other workspaces use it. */
    public record GlobalConflict(String path, String kind, String name, List<String> affectedWorkspaces,
                                 String decision) {}

    /** The caller's wishes: target workspace key, per-path decisions (KEEP, OVERWRITE, COPY) and this installation. */
    public record Request(String workspaceKey, Map<String, String> decisions, boolean admin,
                          Map<String, String> currentFiles) {
        public static Request none() {
            return new Request(null, Map.of(), true, Map.of());
        }
    }

    /** The plan as preview lines: the target workspace, each Global conflict and each note. */
    public List<StagingImportService.Difference> differences() {
        List<StagingImportService.Difference> out = new java.util.ArrayList<>();
        if (workspaceKey == null) return out;
        out.add(new StagingImportService.Difference("import-target", workspaceKey, workspaceKey,
                createsWorkspace ? "new" : "unchanged", List.of(), createsWorkspace ? "willCreate" : "importTarget"));
        for (GlobalConflict c : conflicts)
            out.add(new StagingImportService.Difference("global-conflicts", c.path(), c.name(), "conflict",
                    c.affectedWorkspaces(), "globalConflict", c.decision()));
        for (String note : notes)
            out.add(new StagingImportService.Difference("import-target", workspaceKey, note, "note", List.of(), ""));
        return out;
    }

    /** An import without a workspace: matched as before, nothing scoped. */
    static WorkspaceImportPlan unscoped(Map<String, String> files) {
        return new WorkspaceImportPlan(null, null, false, files, null, List.of(), List.of());
    }
}
