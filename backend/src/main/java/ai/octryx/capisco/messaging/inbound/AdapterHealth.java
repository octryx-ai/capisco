package ai.octryx.capisco.messaging.inbound;

/** The state of one inbound account as the runtime sees it. */
public enum AdapterHealth {
    /** Disabled by an administrator. */
    STOPPED,
    /** Enabled, waiting for an instance to take the lease. */
    WAITING,
    /** Session open and the last poll succeeded. */
    RUNNING,
    /** The last start or poll failed; the next try waits for the backoff. */
    BACKOFF,
    /** No adapter of this type is installed. */
    UNAVAILABLE
}
