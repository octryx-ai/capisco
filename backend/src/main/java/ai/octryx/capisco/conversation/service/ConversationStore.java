package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationAccess;
import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationVisibility;
import ai.octryx.capisco.conversation.model.*;
import ai.octryx.capisco.conversation.repository.ConversationAliasRepository;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationParticipantRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.*;

/**
 * Creates and opens conversations under the visibility rules and resolves old references after merges. Writing
 * entries is {@link ConversationWriter}'s job, merge and split {@link ConversationMerges}'.
 */
@Service
@Transactional
public class ConversationStore {

    private static final int MAX_ALIAS_HOPS = 20;
    private static final Set<String> RECORD_KINDS = Set.of("OBJECT", "ROW");

    private final ConversationRepository conversations;
    private final ConversationEntryRepository entries;
    private final ConversationParticipantRepository participants;
    private final ConversationAliasRepository aliases;
    private final ConversationReferences references;
    private Clock clock = Clock.systemUTC();
    private ConversationEvents events;

    public ConversationStore(ConversationRepository conversations, ConversationEntryRepository entries,
                             ConversationParticipantRepository participants, ConversationAliasRepository aliases,
                             ConversationReferences references) {
        this.conversations = conversations;
        this.entries = entries;
        this.participants = participants;
        this.aliases = aliases;
        this.references = references;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void useEvents(ConversationEvents events) {
        this.events = events;
    }

    ConversationEvents events() {
        return events;
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    Instant now() {
        return clock.instant();
    }

    public OpenConversation create(NewConversation request, ConversationViewer viewer) {
        if (!ConversationVisibility.canCreate(viewer, request.workspaceId(), request.tenantId())) {
            throw ConversationException.forbidden("conversation.createNotAllowed",
                    "You may not start conversations in this workspace or tenant");
        }
        String kind = request.recordKind() == null ? null : request.recordKind().trim().toUpperCase(Locale.ROOT);
        if (kind != null && !kind.isEmpty() && !RECORD_KINDS.contains(kind)) {
            throw ConversationException.invalid("conversation.recordKind", "Record kind must be OBJECT or ROW");
        }
        Conversation c = new Conversation();
        c.setPublicRef(freshReference());
        c.setTenantId(request.tenantId());
        c.setWorkspaceId(request.workspaceId());
        c.setSubject(clip(request.subject(), 500));
        c.setRecordKind(kind == null || kind.isEmpty() ? null : kind);
        c.setRecordType(clip(request.recordType(), 200));
        c.setRecordKey(clip(request.recordKey(), 400));
        c.setCreatedBy(viewer.username());
        c.setCreatedAt(now());
        c.setUpdatedAt(now());
        Conversation saved = conversations.save(c);
        for (NewParticipant p : request.participants()) join(saved.getId(), p);
        return new OpenConversation(saved, ConversationAccess.FULL, participantsOf(saved.getId()));
    }

    /**
     * Links a conversation that is about no record yet (one a mail started, say) to a record. Linking it again to the
     * same record changes nothing; a conversation about another record is refused. Needs full access.
     */
    @Transactional
    public boolean link(String reference, String kind, String type, String key, ConversationViewer viewer) {
        String k = kind == null ? "" : kind.trim().toUpperCase(Locale.ROOT);
        if (!RECORD_KINDS.contains(k)) throw ConversationException.invalid("conversation.recordKind", "Record kind must be OBJECT or ROW");
        if (type == null || type.isBlank() || key == null || key.isBlank()) {
            throw ConversationException.invalid("conversation.recordMissing", "Name the record type and key");
        }
        OpenConversation open = open(reference, viewer);
        if (!open.full()) throw ConversationException.notFound();
        Conversation c = open.conversation();
        String t = clip(type.strip(), 200);
        String id = clip(key.strip(), 400);
        if (k.equals(c.getRecordKind()) && t.equals(c.getRecordType()) && id.equals(c.getRecordKey())) return false;
        if (c.getRecordKind() != null) {
            throw ConversationException.invalid("conversation.recordLinked", "The conversation is about another record");
        }
        c.setRecordKind(k);
        c.setRecordType(t);
        c.setRecordKey(id);
        c.setUpdatedAt(now());
        conversations.save(c);
        return true;
    }

    /** Opens a conversation by its own or an old (merged) reference; nothing visible answers not found. */
    @Transactional(readOnly = true)
    public OpenConversation open(String reference, ConversationViewer viewer) {
        Conversation c = resolve(reference).orElseThrow(ConversationException::notFound);
        return openVisible(c, viewer).orElseThrow(ConversationException::notFound);
    }

    @Transactional(readOnly = true)
    public Optional<OpenConversation> openVisible(Conversation c, ConversationViewer viewer) {
        List<ConversationParticipant> people = participantsOf(c.getId());
        ConversationAccess access = ConversationVisibility.access(viewer, c, people);
        return access == ConversationAccess.NONE ? Optional.empty() : Optional.of(new OpenConversation(c, access, people));
    }

    /** The entries the viewer may see, oldest first. */
    @Transactional(readOnly = true)
    public List<ConversationEntry> entries(OpenConversation open) {
        return ConversationVisibility.visibleEntries(open.access(),
                entries.findByConversationIdOrderByCreatedAtAscIdAsc(open.conversation().getId()));
    }

    /** Conversations about one record the viewer may see, newest first; merged ones are left out. */
    @Transactional(readOnly = true)
    public List<OpenConversation> forRecord(String kind, String type, String key, ConversationViewer viewer) {
        if (kind == null || type == null || key == null) return List.of();
        return conversations.findByRecordKindAndRecordTypeAndRecordKeyOrderByCreatedAtDesc(
                        kind.trim().toUpperCase(Locale.ROOT), type, key).stream()
                .filter(c -> c.getStatus() == ConversationStatus.OPEN)
                .map(c -> openVisible(c, viewer)).flatMap(Optional::stream).toList();
    }

    /** Follows merge aliases from any reference to the conversation that holds its entries now. */
    @Transactional(readOnly = true)
    public Optional<Conversation> resolve(String reference) {
        String ref = ConversationReferences.normal(reference);
        if (ref == null) return Optional.empty();
        Optional<Conversation> found = conversations.findByPublicRef(ref);
        if (found.isEmpty()) {
            found = aliases.findFirstByReferenceAndKindOrderByIdDesc(ref, AliasKind.MERGED)
                    .flatMap(a -> conversations.findById(a.getConversationId()));
        }
        return found.map(this::current);
    }

    @Transactional(readOnly = true)
    public Conversation conversationById(long id) {
        return conversations.findById(id).orElseThrow(ConversationException::notFound);
    }

    @Transactional(readOnly = true)
    public ConversationEntry entryById(long id) {
        return entries.findById(id).orElseThrow(ConversationException::notFound);
    }

    /** The open conversation a possibly merged one leads to. */
    @Transactional(readOnly = true)
    public Conversation current(Conversation c) {
        Conversation at = c;
        for (int hop = 0; hop < MAX_ALIAS_HOPS && at.getStatus() == ConversationStatus.MERGED
                && at.getMergedIntoId() != null; hop++) {
            at = conversations.findById(at.getMergedIntoId()).orElse(at);
        }
        return at;
    }

    public ConversationParticipant addParticipant(String reference, NewParticipant participant,
                                                  ConversationViewer viewer) {
        OpenConversation open = open(reference, viewer);
        if (!open.full()) throw ConversationException.forbidden("conversation.teamOnly", "Only the team may do this");
        return join(open.conversation().getId(), participant);
    }

    /** Adds the participant unless the address is there already; returns the stored row. */
    ConversationParticipant join(Long conversationId, NewParticipant p) {
        String address = address(p.address());
        if (address == null) throw ConversationException.invalid("conversation.address", "Invalid address");
        return participants.findByConversationIdAndAddress(conversationId, address).orElseGet(() -> {
            ConversationParticipant row = new ConversationParticipant();
            row.setConversationId(conversationId);
            row.setAddress(address);
            row.setDisplayName(clip(p.displayName(), 200));
            row.setRole(p.role() == null ? ParticipantRole.CC : p.role());
            row.setExternal(p.external());
            row.setAddedAt(now());
            ConversationParticipant saved = participants.save(row);
            if (events != null) events.participantAdded(conversationId, saved);
            return saved;
        });
    }

    @Transactional(readOnly = true)
    public List<ConversationParticipant> participantsOf(Long conversationId) {
        return participants.findByConversationIdOrderByIdAsc(conversationId);
    }

    /** Lower case and trimmed; null when empty, too long or carrying control characters or separators. */
    public static String address(String raw) {
        if (raw == null) return null;
        String clean = raw.trim().toLowerCase(Locale.ROOT);
        if (clean.isEmpty() || clean.length() > 320) return null;
        if (clean.chars().anyMatch(ch -> ch < 0x20 || ch == 0x7f || ch == ',' || ch == ';' || ch == '<' || ch == '>')) {
            return null;
        }
        return clean;
    }

    private String freshReference() {
        for (int i = 0; i < 10; i++) {
            String ref = references.next();
            if (!conversations.existsByPublicRef(ref)
                    && aliases.findFirstByReferenceAndKindOrderByIdDesc(ref, AliasKind.MERGED).isEmpty()) {
                return ref;
            }
        }
        throw new IllegalStateException("No free conversation reference found");
    }

    static String clip(String text, int max) {
        if (text == null) return null;
        String t = text.strip();
        return t.length() > max ? t.substring(0, max) : t;
    }
}
