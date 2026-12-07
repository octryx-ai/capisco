package ai.octryx.capisco.conversation.snippet;

import java.util.Map;

/**
 * The record field values of the object a conversation is about, as the reader may see them, for the snippet
 * placeholders {@code record.<field>}. Empty when the object has no fields or is not visible.
 */
public interface RecordValues {

    Map<String, String> of(Long workspaceId, String type, String key);
}
