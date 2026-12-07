package ai.octryx.capisco.moduleapi.messaging;

import java.util.Optional;

/** The host's secret encryption, for credentials a module must keep itself, e.g. OAuth tokens. */
public interface SecretSeal {

    /** The encrypted form of a value; never logged or shown. */
    String seal(String plain);

    /** The value of a sealed text; empty when it cannot be opened. */
    Optional<String> open(String sealed);
}
