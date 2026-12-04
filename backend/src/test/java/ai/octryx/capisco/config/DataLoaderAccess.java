package ai.octryx.capisco.config;

import ai.octryx.capisco.user.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

/** Runs the DataLoader's administrator seeding without a container. */
public final class DataLoaderAccess {

    private DataLoaderAccess() {
    }

    public static void run(UserRepository users, PasswordEncoder encoder, String initialPassword) {
        DataLoader loader = new DataLoader();
        ReflectionTestUtils.setField(loader, "userRepository", users);
        ReflectionTestUtils.setField(loader, "passwordEncoder", encoder);
        ReflectionTestUtils.setField(loader, "initialPassword", initialPassword);
        loader.createDefaultAdminUser();
    }
}
