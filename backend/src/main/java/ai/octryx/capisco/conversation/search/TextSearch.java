package ai.octryx.capisco.conversation.search;

import java.time.Instant;
import java.util.List;
import java.util.Set;

/**
 * Finds entries whose subject or text match a query, as candidates only: whoever calls it still decides what the
 * reader may see. Implementations differ by database (PostgreSQL full text, or a plain contains search).
 */
public interface TextSearch {

    /** Where to look: every workspace, or the given ones plus conversations the address takes part in. */
    record Scope(boolean everywhere, Set<Long> workspaces, String participantAddress) {
    }

    /** One matching entry, with a short excerpt around the match (matches marked with « and »). */
    record Candidate(long conversationId, long entryId, String kind, String visibility, Instant createdAt, double rank,
                     String snippet) {
    }

    List<Candidate> find(String query, Scope scope, int limit);
}
