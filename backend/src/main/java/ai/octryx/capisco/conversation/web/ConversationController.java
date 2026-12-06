package ai.octryx.capisco.conversation.web;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationViewers;
import ai.octryx.capisco.conversation.model.ConversationAlias;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.service.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Conversations over REST. Every call resolves the viewer from the session (and the page, when given); the same
 * visibility rules apply as for the page data provider and workflow nodes.
 */
@RestController
@RequestMapping("/api/conversations")
@PreAuthorize("isAuthenticated()")
public class ConversationController {

    public record CreateRequest(Long workspaceId, String subject, String recordKind, String recordType,
                                String recordKey, List<ParticipantRequest> participants) {
    }

    public record ParticipantRequest(String address, String displayName, String role, boolean external) {
    }

    /** No channel here: sending goes through a workflow (node Add message), where approvals and audit apply. */
    public record EntryRequest(String kind, String visibility, String authorName, String authorAddress,
                               List<String> recipients, String subject, String text, String html, String parentId) {
    }

    public record MergeRequest(String into) {
    }

    public record SplitRequest(List<String> entryIds, String subject) {
    }

    private final ConversationViewers viewers;
    private final ConversationStore store;
    private final ConversationWriter writer;
    private final ConversationMerges merges;
    private final ConversationViews views;

    public ConversationController(ConversationViewers viewers, ConversationStore store, ConversationWriter writer,
                                  ConversationMerges merges, ConversationViews views) {
        this.viewers = viewers;
        this.store = store;
        this.writer = writer;
        this.merges = merges;
        this.views = views;
    }

    @GetMapping
    public List<Map<String, Object>> forRecord(@RequestParam String recordKind, @RequestParam String recordType,
                                               @RequestParam String recordKey,
                                               @RequestParam(required = false) Long pageId) {
        return store.forRecord(recordKind, recordType, recordKey, viewers.current(pageId)).stream()
                .map(views::conversation).toList();
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(@RequestBody CreateRequest request,
                                                      @RequestParam(required = false) Long pageId) {
        ConversationViewer viewer = viewers.current(pageId);
        Long workspace = request.workspaceId() != null ? request.workspaceId() : viewer.pageWorkspace();
        List<NewParticipant> people = request.participants() == null ? List.of() : request.participants().stream()
                .map(p -> new NewParticipant(p.address(), p.displayName(), role(p.role()), p.external())).toList();
        OpenConversation open = store.create(new NewConversation(workspace, viewers.ownTenant(), request.subject(),
                request.recordKind(), request.recordType(), request.recordKey(), null, people), viewer);
        return ResponseEntity.status(HttpStatus.CREATED).body(views.conversation(open));
    }

    @GetMapping("/{reference}")
    public Map<String, Object> get(@PathVariable String reference, @RequestParam(required = false) Long pageId) {
        OpenConversation open = store.open(reference, viewers.current(pageId));
        Map<String, Object> out = views.conversation(open);
        if (open.full()) out.put("lineage", merges.lineage(open).stream().map(ConversationController::alias).toList());
        return out;
    }

    @GetMapping("/{reference}/entries")
    public List<Map<String, Object>> entries(@PathVariable String reference,
                                             @RequestParam(required = false) Long pageId) {
        ConversationViewer viewer = viewers.current(pageId);
        OpenConversation open = store.open(reference, viewer);
        return views.entryRows(open, store.entries(open), viewer.username());
    }

    @PostMapping("/{reference}/entries")
    public ResponseEntity<Map<String, Object>> add(@PathVariable String reference, @RequestBody EntryRequest request,
                                                   @RequestParam(required = false) Long pageId) {
        ConversationViewer viewer = viewers.current(pageId);
        OpenConversation open = store.open(reference, viewer);
        var entry = writer.add(open, new NewEntry(EntryKinds.parse(request.kind()), visibility(request.visibility()),
                request.authorName(), request.authorAddress(), request.recipients(), request.subject(), request.text(),
                request.html(), request.parentId(), null, null, null), viewer);
        return ResponseEntity.status(HttpStatus.CREATED).body(views.entryRows(open, List.of(entry), viewer.username()).get(0));
    }

    @PostMapping("/{reference}/participants")
    public Map<String, Object> participant(@PathVariable String reference, @RequestBody ParticipantRequest request,
                                           @RequestParam(required = false) Long pageId) {
        return ConversationViews.participant(store.addParticipant(reference, new NewParticipant(request.address(),
                request.displayName(), role(request.role()), request.external()), viewers.current(pageId)));
    }

    @PostMapping("/{reference}/merge")
    public Map<String, Object> merge(@PathVariable String reference, @RequestBody MergeRequest request,
                                     @RequestParam(required = false) Long pageId) {
        ConversationViewer viewer = viewers.current(pageId);
        var into = merges.merge(reference, request.into(), viewer);
        return views.conversation(store.open(into.getPublicRef(), viewer));
    }

    @PostMapping("/{reference}/split")
    public Map<String, Object> split(@PathVariable String reference, @RequestBody SplitRequest request,
                                     @RequestParam(required = false) Long pageId) {
        ConversationViewer viewer = viewers.current(pageId);
        var created = merges.split(reference, request.entryIds(), request.subject(), viewer);
        return views.conversation(store.open(created.getPublicRef(), viewer));
    }

    @ExceptionHandler(ConversationException.class)
    public ResponseEntity<Map<String, String>> refused(ConversationException e) {
        return ResponseEntity.status(e.status()).body(Map.of("code", e.code(), "error", e.getMessage()));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> invalid(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("code", "conversation.invalid", "error", e.getMessage()));
    }

    private static Map<String, Object> alias(ConversationAlias a) {
        return Map.of("reference", a.getReference(), "kind", a.getKind().name(), "at", String.valueOf(a.getCreatedAt()));
    }

    private static EntryVisibility visibility(String text) {
        if (text == null || text.isBlank()) return null;
        return "internal".equalsIgnoreCase(text.trim()) ? EntryVisibility.INTERNAL : EntryVisibility.PUBLIC;
    }

    private static ParticipantRole role(String text) {
        if (text == null || text.isBlank()) return ParticipantRole.CC;
        try {
            return ParticipantRole.valueOf(text.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw ConversationException.invalid("conversation.role", "Role must be REQUESTER, CC or AGENT");
        }
    }
}
