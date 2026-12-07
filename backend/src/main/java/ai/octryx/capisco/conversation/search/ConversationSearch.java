package ai.octryx.capisco.conversation.search;

import ai.octryx.capisco.conversation.access.ConversationAccess;
import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.Conversation;
import ai.octryx.capisco.conversation.service.ConversationStore;
import ai.octryx.capisco.conversation.service.OpenConversation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

/**
 * Searches conversations for a reader: the text search proposes matching entries, and every one is kept only if the
 * reader may see its conversation and the entry itself, by the same rules as reading. Hits are grouped per
 * conversation, best match first, with counts per entry kind as facets.
 */
public class ConversationSearch {

    public static final int CANDIDATES = 500;

    /** A conversation with matches: its best excerpt and how many visible entries matched. */
    public record Hit(String conversation, String subject, Long workspaceId, String snippet, int matches,
                      Instant lastMatch, double rank) {
    }

    /** The hits, the counts per entry kind over all visible matches, and whether candidates were cut off. */
    public record Result(List<Hit> hits, Map<String, Integer> kinds, int total, boolean truncated) {
    }

    private final TextSearch text;
    private final ConversationStore store;

    public ConversationSearch(TextSearch text, ConversationStore store) {
        this.text = text;
        this.store = store;
    }

    @Transactional(readOnly = true)
    public Result search(ConversationViewer viewer, String query, String kind, int limit) {
        String q = query == null ? "" : query.strip();
        if (q.length() < 2) return new Result(List.of(), Map.of(), 0, false);
        if (q.length() > 200) q = q.substring(0, 200);
        List<TextSearch.Candidate> found = text.find(q, scope(viewer), CANDIDATES);
        Map<Long, Optional<OpenConversation>> readable = new HashMap<>();
        Map<Long, List<TextSearch.Candidate>> byConversation = new LinkedHashMap<>();
        Map<String, Integer> kinds = new TreeMap<>();
        for (TextSearch.Candidate c : found) {
            Optional<OpenConversation> open = readable.computeIfAbsent(c.conversationId(), id -> open(viewer, id));
            if (open.isEmpty() || !visible(open.get().access(), c)) continue;
            String wire = wire(c.kind());
            kinds.merge(wire, 1, Integer::sum);
            if (kind != null && !kind.isBlank() && !kind.equalsIgnoreCase(wire)) continue;
            byConversation.computeIfAbsent(c.conversationId(), id -> new ArrayList<>()).add(c);
        }
        List<Hit> hits = new ArrayList<>();
        for (var entry : byConversation.entrySet()) {
            Conversation conv = readable.get(entry.getKey()).orElseThrow().conversation();
            List<TextSearch.Candidate> matches = entry.getValue();
            TextSearch.Candidate best = matches.stream().max(Comparator.comparingDouble(TextSearch.Candidate::rank)
                    .thenComparing(TextSearch.Candidate::createdAt, Comparator.nullsFirst(Comparator.naturalOrder())))
                    .orElseThrow();
            Instant last = matches.stream().map(TextSearch.Candidate::createdAt).filter(Objects::nonNull)
                    .max(Comparator.naturalOrder()).orElse(null);
            hits.add(new Hit(conv.getPublicRef(), conv.getSubject(), conv.getWorkspaceId(), best.snippet(),
                    matches.size(), last, best.rank()));
        }
        hits.sort(Comparator.comparingDouble(Hit::rank).reversed()
                .thenComparing(Hit::lastMatch, Comparator.nullsLast(Comparator.reverseOrder())));
        int total = hits.size();
        return new Result(hits.size() > limit ? List.copyOf(hits.subList(0, limit)) : List.copyOf(hits), kinds, total,
                found.size() >= CANDIDATES);
    }

    private Optional<OpenConversation> open(ConversationViewer viewer, long id) {
        try {
            return store.openVisible(store.conversationById(id), viewer);
        } catch (RuntimeException gone) {
            return Optional.empty();
        }
    }

    /** Where candidates may come from: everything for administrators, else the reader's workspaces and own conversations. */
    static TextSearch.Scope scope(ConversationViewer viewer) {
        if (viewer.admin() || viewer.system()) return new TextSearch.Scope(true, Set.of(), null);
        Set<Long> spaces = new TreeSet<>();
        if (!viewer.externalRole()) {
            spaces.addAll(viewer.memberWorkspaces());
            if (viewer.viaPage() && viewer.pageWorkspace() != null) spaces.add(viewer.pageWorkspace());
        }
        return new TextSearch.Scope(false, spaces, viewer.address());
    }

    static boolean visible(ConversationAccess access, TextSearch.Candidate c) {
        return access == ConversationAccess.FULL
                || (access == ConversationAccess.PUBLIC_ONLY && "PUBLIC".equals(c.visibility()) && !"NOTE".equals(c.kind()));
    }

    static String wire(String kind) {
        return switch (kind == null ? "" : kind) {
            case "MESSAGE_IN" -> "in";
            case "MESSAGE_OUT" -> "out";
            case "NOTE" -> "note";
            default -> kind == null ? "" : kind.toLowerCase(Locale.ROOT);
        };
    }
}
