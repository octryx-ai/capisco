package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;

/** A user as a module may show them, e.g. in a signature: names, e-mail and the names of their groups. */
public record UserInfo(String username, String displayName, String email, List<String> groups) {

    public UserInfo {
        groups = groups == null ? List.of() : List.copyOf(groups);
    }
}
