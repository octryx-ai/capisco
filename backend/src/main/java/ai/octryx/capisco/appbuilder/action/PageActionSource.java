package ai.octryx.capisco.appbuilder.action;

import java.util.List;
import java.util.Optional;

/**
 * Page actions that come from configuration (e.g. connector WRITE operations). Asked on every
 * catalogue read and lookup, so a connector registered in the platform needs no restart.
 */
public interface PageActionSource {

    /** What the Builder lists. */
    List<PageAction> actions();

    /** One action by id - may also resolve ids that are not listed (e.g. a legacy alias). */
    default Optional<PageAction> action(String id) {
        return actions().stream().filter(a -> a.id().equals(id)).findFirst();
    }
}
