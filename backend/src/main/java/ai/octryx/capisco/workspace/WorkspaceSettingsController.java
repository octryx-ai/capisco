package ai.octryx.capisco.workspace;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The settings of one workspace, opened from its gear button: general fields, members, content and Global objects.
 * Members read them; owners and administrators change them. Every rule is checked here, not in the client.
 */
@RestController
@RequestMapping("/api/workspace-settings/{key}")
@PreAuthorize("isAuthenticated()")
public class WorkspaceSettingsController {

    /** The fields an owner changes on the General tab. */
    public record General(String name, String description, String icon, String color, String startPath) {}

    /** Both member lists, replaced as a whole. */
    public record MemberLists(List<String> owners, List<String> builders) {}

    private final AppWorkspaceRepository workspaces;
    private final AppWorkspaceService service;
    private final AppWorkspaceTexts texts;
    private final WorkspaceAccess access;
    private final WorkspaceMembers members;
    private final WorkspaceContent content;
    private final AuditTrailService audit;

    public WorkspaceSettingsController(AppWorkspaceRepository workspaces, AppWorkspaceService service,
                                       AppWorkspaceTexts texts, WorkspaceAccess access, WorkspaceMembers members,
                                       WorkspaceContent content, AuditTrailService audit) {
        this.workspaces = workspaces;
        this.service = service;
        this.texts = texts;
        this.access = access;
        this.members = members;
        this.content = content;
        this.audit = audit;
    }

    @GetMapping
    public Map<String, Object> settings(@PathVariable String key) {
        AppWorkspace ws = memberOf(key);
        Map<String, Object> out = AppWorkspaceService.dto(ws, null);
        WorkspaceMembers.Members current = members.of(ws.getId());
        out.put("owners", current.owners());
        out.put("builders", current.builders());
        out.put("rights", Map.of("manage", access.canManage(ws.getId()), "build", true, "admin", access.isAdmin()));
        return out;
    }

    @PutMapping("/general")
    public ResponseEntity<?> updateGeneral(@PathVariable String key, @RequestBody General body) {
        AppWorkspace ws = memberOf(key);
        access.requireManage(ws.getId(), "change the workspace settings");
        AppWorkspaceRules.Input input = new AppWorkspaceRules.Input(ws.getKey(), body.name(), body.description(),
                body.icon(), body.color(), ws.getSortOrder(), ws.getApplicationIds(), body.startPath(), null, null);
        List<String> problems = service.problems(input, ws.getId());
        if (!problems.isEmpty()) return ResponseEntity.badRequest().body(Map.of("errors", problems));
        AppWorkspace saved = service.update(ws.getId(), input).orElseThrow();
        texts.register(saved);
        audit.record("UPDATE", "WORKSPACE", String.valueOf(saved.getId()), "Updated workspace settings " + saved.getKey());
        return ResponseEntity.ok(AppWorkspaceService.dto(saved, null));
    }

    /** The workspace's look in the shell (see WorkspaceTheme); an empty body goes back to the instance design. */
    @PutMapping("/theme")
    public Map<String, Object> updateTheme(@PathVariable String key, @RequestBody(required = false) Map<String, Object> body) {
        AppWorkspace ws = memberOf(key);
        access.requireManage(ws.getId(), "change the workspace theme");
        ws.setTheme(WorkspaceTheme.write(body));
        AppWorkspace saved = workspaces.save(ws);
        audit.record("UPDATE", "WORKSPACE", String.valueOf(saved.getId()), "Updated workspace theme " + saved.getKey());
        return AppWorkspaceService.dto(saved, null);
    }

    @PutMapping("/members")
    public WorkspaceMembers.Members updateMembers(@PathVariable String key, @RequestBody MemberLists body) {
        AppWorkspace ws = memberOf(key);
        return members.update(ws.getId(), body.owners(), body.builders());
    }

    @GetMapping("/people")
    public List<Map<String, Object>> people(@PathVariable String key, @RequestParam(defaultValue = "") String q) {
        return members.people(memberOf(key).getId(), q);
    }

    @GetMapping("/content")
    public Map<String, Object> content(@PathVariable String key) {
        return content.owned(memberOf(key).getId());
    }

    @GetMapping("/data-sources")
    public List<Map<String, Object>> dataSources(@PathVariable String key) {
        return content.dataSources(memberOf(key).getId());
    }

    @GetMapping("/globals")
    public Map<String, Object> globals(@PathVariable String key) {
        return new LinkedHashMap<>(content.globals(memberOf(key).getId()));
    }

    /** The workspace when the user is a member or an administrator; a 403 otherwise, also for unknown keys. */
    private AppWorkspace memberOf(String key) {
        AppWorkspace ws = workspaces.findByKey(key).orElse(null);
        if (ws == null || !access.canBuildIn(ws.getId()))
            throw new WorkspaceAccessDenied("Only members of this workspace and administrators see its settings");
        return ws;
    }
}
