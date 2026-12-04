package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;
import java.util.Map;

/**
 * Context outside the layout, mirroring the {@code Environment} of pageCheckStatic.ts for the shared vectors; every
 * piece is optional (null = unknown), and rules whose piece is missing stay silent.
 *
 * @param pages        all pages that can be linked to (link targets)
 * @param thisPage     the page under check itself (reachability)
 * @param menuPaths    paths of all menu entries and application start paths, flat and unordered
 * @param linkedFrom   ids of the pages that link to THIS page
 * @param languages    the active languages, the default one marked
 * @param translations existing translation keys per language code, all namespaces together
 */
public record PageCheckContext(List<PageInfo> pages,
                               PageInfo thisPage,
                               List<String> menuPaths,
                               List<Long> linkedFrom,
                               List<Language> languages,
                               Map<String, List<String>> translations) {

    /** Nothing known: only the rules that decide from the layout alone run. */
    public static final PageCheckContext NONE = new PageCheckContext(null, null, null, null, null, null);

    /**
     * What has to be known about a page in order to link to it.
     *
     * @param slug      technical name for the address; if absent the display name applies
     * @param published is there a published revision? null = unknown
     */
    public record PageInfo(Long id, String name, String slug, Boolean published) {
    }

    /** An active language. */
    public record Language(String code, String name, @JsonProperty("isDefault") Boolean isDefault) {
    }
}
