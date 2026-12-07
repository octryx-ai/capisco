package ai.octryx.capisco.conversation.snippet;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationVisibility;
import ai.octryx.capisco.conversation.service.ConversationException;
import ai.octryx.capisco.conversation.service.ConversationStore;
import ai.octryx.capisco.conversation.service.OpenConversation;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Text snippets of a workspace: the team's, which its team edits, and each person's own. Inserting one fills its
 * placeholders from a conversation the reader may fully read, so a snippet never shows what its user could not see.
 */
@Service
public class ConversationSnippets {

    private static final Pattern PROMPT = Pattern.compile("[a-z][a-z0-9_]{0,39}");

    /** What a person edits: name, language, text and the values asked on insert. */
    public record Draft(String name, String language, String body, List<String> prompts, boolean personal) {
    }

    private final ConversationSnippetRepository snippets;
    private final ConversationSnippetVersionRepository versions;
    private final ConversationStore store;
    private Clock clock = Clock.systemUTC();
    private RecordValues records = (workspace, type, key) -> Map.of();
    private java.util.function.UnaryOperator<String> names = n -> n;

    public ConversationSnippets(ConversationSnippetRepository snippets, ConversationSnippetVersionRepository versions,
                                ConversationStore store) {
        this.snippets = snippets;
        this.versions = versions;
        this.store = store;
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void useNames(ai.octryx.capisco.conversation.service.PersonNames names) {
        this.names = names::of;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void useRecords(RecordValues records) {
        this.records = records;
    }

    /** The team's snippets of the workspace and the reader's own, by name; an outsider gets none. */
    @Transactional(readOnly = true)
    public List<ConversationSnippet> available(ConversationViewer viewer, long workspaceId) {
        if (!ConversationVisibility.teamOf(viewer, workspaceId)) return List.of();
        return snippets.findByWorkspaceIdOrderByNameAsc(workspaceId).stream()
                .filter(s -> s.getOwner() == null || s.getOwner().equals(viewer.username())).toList();
    }

    /** The workspace of a conversation the reader may fully read. */
    @Transactional(readOnly = true)
    public long workspaceOf(ConversationViewer viewer, String reference) {
        OpenConversation open = store.open(reference, viewer);
        if (!open.full() || open.conversation().getWorkspaceId() == null) throw ConversationException.notFound();
        return open.conversation().getWorkspaceId();
    }

    @Transactional
    public ConversationSnippet create(ConversationViewer viewer, long workspaceId, Draft draft) {
        if (!ConversationVisibility.teamOf(viewer, workspaceId)) {
            throw ConversationException.forbidden("snippet.notAllowed", "Only the workspace's team keeps snippets");
        }
        ConversationSnippet s = new ConversationSnippet();
        s.setWorkspaceId(workspaceId);
        s.setOwner(draft.personal() ? viewer.username() : null);
        return save(s, draft, viewer.username());
    }

    @Transactional
    public ConversationSnippet update(ConversationViewer viewer, long id, Draft draft) {
        ConversationSnippet s = editable(viewer, id);
        versions.save(version(s));
        return save(s, draft, viewer.username());
    }

    /**
     * A team snippet arriving with a staging import, matched by name in the workspace: "created", "changed" (the old
     * text kept as a version) or "unchanged". The text is checked as when someone saves it.
     */
    @Transactional
    public String importTeam(long workspaceId, Draft draft, String by) {
        String name = draft.name() == null ? "" : draft.name().strip();
        ConversationSnippet s = snippets.findByWorkspaceIdOrderByNameAsc(workspaceId).stream()
                .filter(x -> x.getOwner() == null && x.getName().equals(name)).findFirst().orElse(null);
        if (s == null) {
            s = new ConversationSnippet();
            s.setWorkspaceId(workspaceId);
            save(s, new Draft(name, draft.language(), draft.body(), draft.prompts(), false), by);
            return "created";
        }
        String language = draft.language() == null || draft.language().isBlank() ? null : draft.language().strip();
        if (Objects.equals(s.getBody(), draft.body()) && Objects.equals(s.getLanguage(), language)
                && promptsOf(s).equals(draft.prompts() == null ? List.of() : draft.prompts())) return "unchanged";
        versions.save(version(s));
        save(s, new Draft(name, draft.language(), draft.body(), draft.prompts(), false), by);
        return "changed";
    }

    @Transactional
    public void delete(ConversationViewer viewer, long id) {
        ConversationSnippet s = editable(viewer, id);
        versions.deleteBySnippetId(s.getId());
        snippets.delete(s);
    }

    @Transactional(readOnly = true)
    public List<ConversationSnippetVersion> history(ConversationViewer viewer, long id) {
        return versions.findBySnippetIdOrderByVersionDesc(editable(viewer, id).getId());
    }

    /** The snippet's text for the conversation, placeholders filled; unknown placeholders are refused, not left in. */
    @Transactional(readOnly = true)
    public String render(ConversationViewer viewer, long id, String reference, Map<String, String> prompts) {
        ConversationSnippet s = snippets.findById(id).orElseThrow(ConversationException::notFound);
        OpenConversation open = store.open(reference, viewer);
        if (!open.full() || !Objects.equals(open.conversation().getWorkspaceId(), s.getWorkspaceId())
                || (s.getOwner() != null && !s.getOwner().equals(viewer.username()))) {
            throw ConversationException.notFound();
        }
        Map<String, String> values = SnippetText.values(open, viewer, prompts == null ? Map.of() : prompts, promptsOf(s), clock);
        values.put("me.name", Objects.toString(names.apply(viewer.username()), ""));
        var c = open.conversation();
        if ("OBJECT".equals(c.getRecordKind()) && c.getRecordType() != null && c.getRecordKey() != null) {
            records.of(c.getWorkspaceId(), c.getRecordType(), c.getRecordKey()).forEach((k, v) -> values.put("record." + k, v));
        }
        return SnippetText.fill(s.getBody(), values);
    }

    public static List<String> promptsOf(ConversationSnippet s) {
        if (s.getPrompts() == null || s.getPrompts().isBlank()) return List.of();
        return Arrays.stream(s.getPrompts().split(",")).map(String::strip).filter(p -> !p.isEmpty()).toList();
    }

    private ConversationSnippet editable(ConversationViewer viewer, long id) {
        ConversationSnippet s = snippets.findById(id).orElseThrow(ConversationException::notFound);
        boolean mine = s.getOwner() != null && s.getOwner().equals(viewer.username());
        boolean team = s.getOwner() == null && ConversationVisibility.teamOf(viewer, s.getWorkspaceId());
        if (!mine && !team) throw ConversationException.notFound();
        return s;
    }

    private ConversationSnippet save(ConversationSnippet s, Draft draft, String by) {
        String name = draft.name() == null ? "" : draft.name().strip();
        String body = draft.body() == null ? "" : draft.body();
        if (name.isEmpty() || name.length() > 120) throw ConversationException.invalid("snippet.name", "Give the snippet a name");
        if (body.isBlank() || body.length() > 20_000) throw ConversationException.invalid("snippet.body", "The text is empty or too long");
        List<String> prompts = draft.prompts() == null ? List.of() : draft.prompts().stream().map(String::strip)
                .filter(p -> !p.isEmpty()).distinct().toList();
        if (prompts.size() > 10 || !prompts.stream().allMatch(p -> PROMPT.matcher(p).matches())) {
            throw ConversationException.invalid("snippet.prompts", "Up to ten values asked, named in lower case");
        }
        SnippetText.check(body, prompts);
        s.setName(name);
        s.setLanguage(draft.language() == null || draft.language().isBlank() ? null : draft.language().strip());
        s.setBody(body);
        s.setPrompts(String.join(",", prompts));
        s.setVersion(s.getVersion() + 1);
        s.setUpdatedBy(by);
        s.setUpdatedAt(clock.instant());
        return snippets.save(s);
    }

    private ConversationSnippetVersion version(ConversationSnippet s) {
        ConversationSnippetVersion v = new ConversationSnippetVersion();
        v.setSnippetId(s.getId());
        v.setVersion(s.getVersion());
        v.setName(s.getName());
        v.setBody(s.getBody());
        v.setSavedBy(s.getUpdatedBy());
        v.setSavedAt(s.getUpdatedAt());
        return v;
    }
}
