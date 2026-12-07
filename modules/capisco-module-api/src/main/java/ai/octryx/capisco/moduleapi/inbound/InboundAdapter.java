package ai.octryx.capisco.moduleapi.inbound;

import ai.octryx.capisco.moduleapi.messaging.SettingField;

import java.time.Duration;
import java.util.List;

/**
 * A long-running source of messages, e.g. a mailbox reader. Administrators create accounts of this type with the
 * fields of {@link #settings()}; the host opens one {@link InboundSession} per account under a lease and polls it.
 */
public interface InboundAdapter {

    /** Stable type id stored on accounts: lowercase letters, digits and dashes. */
    String type();

    String label();

    /** The account form the host renders; secrets are {@link SettingField.Type#SECRET} fields. */
    List<SettingField> settings();

    /** Gap between polls of one account while nothing fails. */
    default Duration pollInterval() {
        return Duration.ofSeconds(60);
    }

    /** Gap between polls of one account; by default {@link #pollInterval()}. */
    default Duration pollInterval(AdapterAccount account) {
        return pollInterval();
    }

    /** Tries the account's connection without reading messages; for the administration's test button. */
    default ConnectionCheck test(AdapterAccount account) {
        return ConnectionCheck.unsupported();
    }

    /** Connects an account; an exception counts as a failed start and starts the backoff. */
    InboundSession open(AdapterAccount account) throws Exception;
}
