package ai.octryx.capisco.conversation.model;

/** What an entry of a conversation is; the wire value is what the conversation widget reads. */
public enum EntryKind {
    MESSAGE_IN("in"), MESSAGE_OUT("out"), NOTE("note"), EVENT("event");

    private final String wire;

    EntryKind(String wire) {
        this.wire = wire;
    }

    public String wire() {
        return wire;
    }
}
