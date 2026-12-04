package ai.octryx.capisco.stage;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.Locale;

/**
 * Which stage this installation is ({@code APP_STAGE}, e.g. {@code non-prod} or {@code prod}); objects may name the stages they exist on.
 * Empty marker means everywhere; a marked object on an installation without {@code APP_STAGE} does not exist.
 */
@Service
public class StageService {

    private final String current;

    public StageService(@Value("${app.stage:}") String current) {
        this.current = current == null ? "" : current.trim().toLowerCase(Locale.ROOT);
    }

    public String current() {
        return current;
    }

    /** Does an object with this marker exist on this installation? */
    public boolean allows(String stages) {
        return allows(stages, current);
    }

    static boolean allows(String stages, String current) {
        if (stages == null || stages.isBlank()) {
            return true;
        }
        return !current.isEmpty() && Arrays.stream(stages.split(","))
                .map(s -> s.trim().toLowerCase(Locale.ROOT)).anyMatch(current::equals);
    }
}
