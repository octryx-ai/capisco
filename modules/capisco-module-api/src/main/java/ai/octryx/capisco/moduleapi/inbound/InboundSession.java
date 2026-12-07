package ai.octryx.capisco.moduleapi.inbound;

/**
 * An open connection of one account, held while this instance owns the account's lease. The host calls {@link #poll}
 * from one thread at a time and {@link #close} when the lease ends, the account is stopped or the host shuts down.
 */
public interface InboundSession extends AutoCloseable {

    /** Fetches what arrived and hands it to the host; an exception counts as a failed poll and starts the backoff. */
    PollOutcome poll() throws Exception;

    @Override
    void close();
}
