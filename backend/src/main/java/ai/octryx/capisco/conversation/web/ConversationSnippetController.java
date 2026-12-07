package ai.octryx.capisco.conversation.web;

import ai.octryx.capisco.conversation.access.ConversationViewers;
import ai.octryx.capisco.conversation.service.ConversationException;
import ai.octryx.capisco.conversation.snippet.ConversationSnippet;
import ai.octryx.capisco.conversation.snippet.ConversationSnippets;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Text snippets for answers and notes. The list comes for a conversation (its workspace) or a workspace, and the
 * page parameter lets readers through a page work with the snippets of that page's workspace.
 */
@RestController
@RequestMapping("/api/conversation-snippets")
@PreAuthorize("isAuthenticated()")
public class ConversationSnippetController {

    public record SnippetRequest(Long workspaceId, String conversation, String name, String language, String body,
                                 List<String> prompts, boolean personal) {
    }

    public record RenderRequest(String conversation, Map<String, String> prompts) {
    }

    private final ConversationViewers viewers;
    private final ConversationSnippets snippets;

    public ConversationSnippetController(ConversationViewers viewers, ConversationSnippets snippets) {
        this.viewers = viewers;
        this.snippets = snippets;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(required = false) String conversation,
                                          @RequestParam(required = false) Long workspaceId,
                                          @RequestParam(required = false) Long pageId) {
        var viewer = viewers.current(pageId);
        long workspace = conversation != null ? snippets.workspaceOf(viewer, conversation)
                : Optional.ofNullable(workspaceId).orElseThrow(() -> ConversationException.invalid("snippet.workspace",
                "Name a conversation or a workspace"));
        return snippets.available(viewer, workspace).stream().map(ConversationSnippetController::view).toList();
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(@RequestBody SnippetRequest request,
                                                      @RequestParam(required = false) Long pageId) {
        var viewer = viewers.current(pageId);
        long workspace = request.conversation() != null ? snippets.workspaceOf(viewer, request.conversation())
                : Optional.ofNullable(request.workspaceId()).orElseThrow(() -> ConversationException.invalid(
                "snippet.workspace", "Name a conversation or a workspace"));
        var saved = snippets.create(viewer, workspace, draft(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(view(saved));
    }

    @PutMapping("/{id}")
    public Map<String, Object> update(@PathVariable long id, @RequestBody SnippetRequest request,
                                      @RequestParam(required = false) Long pageId) {
        return view(snippets.update(viewers.current(pageId), id, draft(request)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable long id, @RequestParam(required = false) Long pageId) {
        snippets.delete(viewers.current(pageId), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/versions")
    public List<Map<String, Object>> versions(@PathVariable long id, @RequestParam(required = false) Long pageId) {
        return snippets.history(viewers.current(pageId), id).stream().map(v -> Map.<String, Object>of(
                "version", v.getVersion(), "name", v.getName(), "body", v.getBody(),
                "savedBy", Objects.toString(v.getSavedBy(), ""), "savedAt", v.getSavedAt().toString())).toList();
    }

    @PostMapping("/{id}/render")
    public Map<String, Object> render(@PathVariable long id, @RequestBody RenderRequest request,
                                      @RequestParam(required = false) Long pageId) {
        return Map.of("text", snippets.render(viewers.current(pageId), id, request.conversation(), request.prompts()));
    }

    @ExceptionHandler(ConversationException.class)
    public ResponseEntity<Map<String, String>> refused(ConversationException e) {
        return ResponseEntity.status(e.status()).body(Map.of("code", e.code(), "error", e.getMessage()));
    }

    private static ConversationSnippets.Draft draft(SnippetRequest r) {
        return new ConversationSnippets.Draft(r.name(), r.language(), r.body(), r.prompts(), r.personal());
    }

    static Map<String, Object> view(ConversationSnippet s) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", s.getId());
        out.put("name", s.getName());
        out.put("language", s.getLanguage());
        out.put("body", s.getBody());
        out.put("prompts", ConversationSnippets.promptsOf(s));
        out.put("personal", s.getOwner() != null);
        out.put("version", s.getVersion());
        out.put("updatedBy", s.getUpdatedBy());
        out.put("updatedAt", s.getUpdatedAt() == null ? null : s.getUpdatedAt().toString());
        return out;
    }
}
