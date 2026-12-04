package ai.octryx.capisco.moduleapi;

import java.util.Map;

/**
 * The host's language management, offered to modules: texts registered as English source under a stable key get translated.
 * A text a person wrote by hand is never overwritten.
 */
public interface SourceTexts {

    /**
     * Registers every text of one owner as {@code key -> English text}, replacing the owner's previous set.
     * Unchanged texts write nothing, and the caller's write never fails because of it.
     */
    void register(String ownerType, long ownerId, String ownerName, Map<String, String> englishByKey);
}
