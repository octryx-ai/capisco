package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.service.PersonNames;
import ai.octryx.capisco.ontology.Stub;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PersonNamesTest {

    @Test
    @DisplayName("A person is shown by first and last name; without one, or unknown, by the user name")
    void names() {
        User narawan = new User();
        narawan.setUsername("narawan.k");
        narawan.setFirstName("Narawan");
        narawan.setLastName("Kitpon");
        User bare = new User();
        bare.setUsername("svc");
        UserRepository users = Stub.of(UserRepository.class).on("findByUsername", a -> switch (String.valueOf(a[0])) {
            case "narawan.k" -> Optional.of(narawan);
            case "svc" -> Optional.of(bare);
            default -> Optional.empty();
        }).get();
        PersonNames names = new PersonNames(users);
        assertEquals("Narawan Kitpon", names.of("narawan.k"));
        assertEquals("svc", names.of("svc"));
        assertEquals("system", names.of("system"));
    }
}
