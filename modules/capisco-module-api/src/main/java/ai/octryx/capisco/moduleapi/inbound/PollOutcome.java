package ai.octryx.capisco.moduleapi.inbound;

/** What one poll did. {@code moreWaiting} asks the host to poll again soon instead of after the full interval. */
public record PollOutcome(int received, boolean moreWaiting, String note) {

    public static PollOutcome idle() {
        return new PollOutcome(0, false, null);
    }
}
