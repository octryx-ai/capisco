package ai.octryx.capisco.appbuilder.action;

import ai.octryx.capisco.appbuilder.provider.PageProviderContract;

import java.util.List;
import java.util.Map;

/**
 * A server-side action a Builder button can run (properties.serverAction) - the write
 * counterpart of PageDataProvider.
 *
 * <p>Nothing comes from the browser but declared parameter values: the page must
 * declare the action on a published button, parameters are validated like provider
 * parameters, and the implementation enforces its own rights.
 */
public interface PageAction {

    String id();

    /** English text or an i18n key (see {@code LabelTexts}). */
    String label();

    List<PageProviderContract.Param> params();

    /** Runs the action for the current user; returns a small result (shown/used by the page). */
    Map<String, Object> execute(Map<String, String> params);

    /**
     * Same, with the page the button belongs to. Actions whose configuration lives on the
     * published page (e.g. which workflow runs a model operation) override this and read it
     * through {@link PublishedPageLayouts} - never from the request.
     */
    default Map<String, Object> execute(Map<String, String> params, Long pageId) {
        return execute(params);
    }
}
