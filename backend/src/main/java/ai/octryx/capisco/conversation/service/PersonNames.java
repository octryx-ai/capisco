package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.user.UserRepository;
import org.springframework.stereotype.Component;

import java.util.Objects;

/** The name a person is shown by in conversations: first and last name, else the user name. */
@Component
public class PersonNames {

    private final UserRepository users;

    public PersonNames(UserRepository users) {
        this.users = users;
    }

    public String of(String username) {
        if (username == null || username.isBlank()) return username;
        return users.findByUsername(username)
                .map(u -> String.join(" ", Objects.toString(u.getFirstName(), ""), Objects.toString(u.getLastName(), "")).strip())
                .filter(n -> !n.isEmpty()).orElse(username);
    }

    /** Without the user store (as in slim tests) a person is shown by the user name. */
    static String of(org.springframework.beans.factory.ObjectProvider<PersonNames> names, String username) {
        PersonNames n = names == null ? null : names.getIfAvailable();
        return n == null ? username : n.of(username);
    }
}
