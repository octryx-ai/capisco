package ai.octryx.capisco.appbuilder.provider;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * A server-side source a Builder page binds as a named query (kind "provider"), answering columns and rows like SQL.
 * Implementations are Spring components; parameters are validated by {@link PageProviderService} before {@link
 * #read}.
 */
public interface PageDataProvider {

    /** Stable id stored in page layouts, e.g. {@code kserve.inferenceservices}. */
    String id();

    /** English text or an i18n key (see {@code LabelTexts}). */
    String label();

    /** English text or an i18n key; empty when there is nothing to add. */
    String description();

    List<PageProviderContract.Column> columns();

    List<PageProviderContract.Param> params();

    /** Empty when the provider can answer; otherwise an i18n key saying why not. */
    Optional<String> unavailableReason();

    /**
     * Personal-data columns of this provider and their mask type; empty by default. Undeclared keys are masked fully
     * while masking is on.
     */
    default Map<String, ai.octryx.capisco.privacy.MaskType> personalColumns() {
        return Map.of();
    }

    /**
     * Parameters whose value a viewer cannot choose: for a viewer without EDIT the value must equal the literal value
     * of that parameter in the page's PUBLISHED query (a query text, e.g. PromQL, that the server would otherwise run
     * as the browser sends it). Empty by default.
     */
    default java.util.Set<String> pinnedParams() {
        return java.util.Set.of();
    }

    /** Smallest refresh interval a page may request for this provider. */
    default long minRefreshMs() {
        return 5000;
    }

    /**
     * Reads at most {@code limit} rows. {@code params} holds only declared,
     * validated names; absent optional parameters are missing from the map.
     */
    PageProviderContract.Rows read(Map<String, String> params, int limit);

    /** The read for a page whose VIEW was checked; providers whose rows depend on the page's workspace override it. */
    default PageProviderContract.Rows read(Map<String, String> params, int limit, Long pageId) {
        return read(params, limit);
    }
}
