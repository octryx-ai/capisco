package ai.octryx.capisco.moduleapi.inbound;

import java.util.List;

/** The result of an account's connection test, e.g. the folders a mailbox offers; never carries a secret. */
public record ConnectionCheck(boolean ok, String message, List<String> details) {

    public ConnectionCheck {
        details = details == null ? List.of() : List.copyOf(details);
    }

    public static ConnectionCheck unsupported() {
        return new ConnectionCheck(false, "This adapter has no connection test", List.of());
    }
}
