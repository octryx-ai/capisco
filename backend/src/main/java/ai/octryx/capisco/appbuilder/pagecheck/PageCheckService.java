package ai.octryx.capisco.appbuilder.pagecheck;

import ai.octryx.capisco.application.service.ApplicationService;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.service.LanguageService;
import ai.octryx.capisco.menu.service.MenuItemService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Runs the static page check with context read server-side, matching what the builder collects; a source that fails
 * stays unknown. Callers check VIEW first; no surrounding transaction, so one failing source cannot roll back the
 * rest.
 */
@Service
public class PageCheckService {

    private static final Logger log = LoggerFactory.getLogger(PageCheckService.class);

    /** What an unreadable or missing revision is checked as - the builder does the same. */
    private static final String EMPTY_LAYOUT = "{}";

    /**
     * The page id behind {@code pageId} (links) or a button's {@code navigateTo}, or in a {@code /appbuilder/<id>/view}
     * path - also inside JSON-in-JSON, where it reads {@code \"pageId\"}. Mirrors pageCheckService.ts.
     */
    static final Pattern LINK_IN_LAYOUT =
            Pattern.compile("\\\\?\"(?:pageId|navigateTo)\\\\?\"" + Js.WS + "*:" + Js.WS + "*\\\\?\"?(\\d+)|/appbuilder/(\\d+)/view");

    private final AppBuilderPageRepository pageRepo;
    private final AppBuilderPageVersionRepository versionRepo;
    private final AppBuilderPageAccessService access;
    private final MenuItemService menus;
    private final ApplicationService applications;
    private final LanguageService languages;
    private final TranslationRepository translations;

    public PageCheckService(AppBuilderPageRepository pageRepo,
                            AppBuilderPageVersionRepository versionRepo,
                            AppBuilderPageAccessService access,
                            MenuItemService menus,
                            ApplicationService applications,
                            LanguageService languages,
                            TranslationRepository translations) {
        this.pageRepo = pageRepo;
        this.versionRepo = versionRepo;
        this.access = access;
        this.menus = menus;
        this.applications = applications;
        this.languages = languages;
        this.translations = translations;
    }

    /** Checks the page's working revision (draft, else active, else latest) - what the builder's editor holds. */
    public Optional<List<Finding>> checkDraft(Long pageId) {
        return pageRepo.findById(pageId).map(page -> check(page, draftLayout(page)));
    }

    /**
     * Checks a layout that is not stored yet (a publish gate, a tool that builds a page) against the context of an
     * existing page. An unreadable layout is checked as an empty page, as the builder does.
     */
    public Optional<List<Finding>> check(Long pageId, String layoutJson) {
        return pageRepo.findById(pageId).map(page -> check(page, layoutJson));
    }

    private List<Finding> check(AppBuilderPage page, String layoutJson) {
        PageCheckContext context = contextFor(page);
        try {
            return withCharts(withPrivacy(PageCheck.check(layoutJson, context), layoutJson), layoutJson);
        } catch (IllegalArgumentException notJson) {
            return PageCheck.check(EMPTY_LAYOUT, context);
        }
    }

    private ai.octryx.capisco.privacy.PrivacyPageCheck privacy;

    /** Optional so that plain unit tests can build the service; in the application it is always there. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setPrivacy(ai.octryx.capisco.privacy.PrivacyPageCheck privacy) {
        this.privacy = privacy;
    }

    /**
     * The personal-data hints - server-only, they need the per-field decisions of the data management,
     * which the builder's static check does not have. Appended after the shared rules, so the shared vectors stay
     * untouched.
     */
    private List<Finding> withPrivacy(List<Finding> findings, String layoutJson) {
        if (privacy == null) return findings;
        List<ai.octryx.capisco.privacy.PrivacyPageCheck.Hint> hints = quietly("personal data",
                () -> {
                    try {
                        return privacy.check(new com.fasterxml.jackson.databind.ObjectMapper().readTree(layoutJson));
                    } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
                        return List.<ai.octryx.capisco.privacy.PrivacyPageCheck.Hint>of();
                    }
                });
        if (hints == null || hints.isEmpty()) return findings;
        List<Finding> out = new ArrayList<>(findings);
        for (var h : hints) {
            out.add(new Finding(h.rule(), Finding.HINT, h.key(), null, null, h.statement(), h.column(), "privacy",
                    h.message(), h.textKey(), h.values()));
        }
        return out;
    }

    private ai.octryx.capisco.appbuilder.chart.ChartPageCheck charts;

    /** Optional so that plain unit tests can build the service; in the application it is always there. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setCharts(ai.octryx.capisco.appbuilder.chart.ChartPageCheck charts) {
        this.charts = charts;
    }

    /**
     * The chart page queries - server-only like the personal-data hints: a chart is planned against its
     * dataset's fields, metrics and privacy decisions, which only the server has. An error is what the chart query
     * would be refused for at run time.
     */
    private List<Finding> withCharts(List<Finding> findings, String layoutJson) {
        if (charts == null) return findings;
        List<Finding> found = quietly("chart queries", () -> {
            try {
                return charts.check(new com.fasterxml.jackson.databind.ObjectMapper().readTree(layoutJson));
            } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
                return List.<Finding>of();
            }
        });
        if (found == null || found.isEmpty()) return findings;
        List<Finding> out = new ArrayList<>(findings);
        out.addAll(found);
        return out;
    }

    /** The context of one page, as the current user's builder would gather it. */
    public PageCheckContext contextFor(AppBuilderPage page) {
        // Every page the user may view, not only those of this page's design: a link may lead into another design
        // (e.g. an overview page -> a detail page) and is not dead for that.
        List<AppBuilderPage> viewable = quietly("pages", () -> access.filterViewable(
                pageRepo.findAll(org.springframework.data.domain.Sort.by("id"))));
        List<PageCheckContext.PageInfo> pages = null;
        PageCheckContext.PageInfo thisPage = null;
        if (viewable != null) {
            pages = new ArrayList<>();
            for (AppBuilderPage p : viewable) {
                // A page without an active revision was never published - a link to it leads nowhere.
                boolean published = p.getActiveVersion() != null && p.getActiveVersion() != 0;
                PageCheckContext.PageInfo info = new PageCheckContext.PageInfo(p.getId(), p.getName(), p.getSlug(), published);
                pages.add(info);
                if (p.getId().equals(page.getId())) thisPage = info;
            }
        }

        List<String> menuPaths = menuPaths();

        List<PageCheckContext.Language> active = null;
        Map<String, List<String>> keys = null;
        List<Language> languageRows = quietly("languages", languages::getActiveLanguages);
        if (languageRows != null && !languageRows.isEmpty()) {
            Map<String, List<String>> existing = quietly("translations", () -> keysPerLanguage(languageRows));
            // A language whose keys could not be read would mean: every key is missing there. So say nothing.
            if (existing != null) {
                active = new ArrayList<>();
                for (Language l : languageRows) {
                    active.add(new PageCheckContext.Language(l.getLanguageCode(), l.getLanguageName(), l.isDefaultLanguage()));
                }
                keys = existing;
            }
        }

        List<Long> linkedFrom = null;
        if (thisPage != null && menuPaths != null) {
            // If a menu leads to the page, the expensive search for links is unnecessary.
            linkedFrom = PageCheck.menuLeadsTo(thisPage, menuPaths) ? List.of() : linkingPages(page.getId(), viewable);
        }

        return new PageCheckContext(pages, thisPage, menuPaths, linkedFrom, active, keys);
    }

    /** The global menu plus every application's menu and start path - as far as the user's roles reach. */
    private List<String> menuPaths() {
        Set<String> roles = currentRoles();
        List<String> paths = new ArrayList<>();
        List<Map<String, Object>> global = quietly("menu", () -> menus.getMenuStructureForRoles(roles));
        collectPaths(global, paths);
        List<Map<String, Object>> apps = quietly("applications", () -> applications.getApplicationsForRoles(roles));
        if (apps != null) {
            for (Map<String, Object> app : apps) {
                if (app.get("startPath") != null && !String.valueOf(app.get("startPath")).isEmpty()) {
                    paths.add(String.valueOf(app.get("startPath")));
                }
                collectPaths(app.get("menu"), paths);
            }
        }
        return global != null || apps != null ? paths : null;
    }

    private static void collectPaths(Object tree, List<String> into) {
        if (!(tree instanceof List<?> entries)) return;
        for (Object e : entries) {
            if (!(e instanceof Map<?, ?> entry)) continue;
            Object path = entry.get("path");
            if (path != null && !String.valueOf(path).isEmpty()) into.add(String.valueOf(path));
            collectPaths(entry.get("children"), into);
        }
    }

    private Map<String, List<String>> keysPerLanguage(List<Language> active) {
        Map<String, List<String>> out = new HashMap<>();
        for (Language l : active) {
            // Every namespace counts for "does this key exist" - one finding too few beats one that is not true.
            Set<String> keys = new HashSet<>();
            for (TranslationEntry t : translations.findByLanguageCode(l.getLanguageCode())) keys.add(t.getTranslationKey());
            out.put(l.getLanguageCode(), new ArrayList<>(keys));
        }
        return out;
    }

    /** The first other page whose working revision links here - one is enough to make the page reachable. */
    private List<Long> linkingPages(Long pageId, List<AppBuilderPage> others) {
        if (others == null) return List.of();
        String wanted = String.valueOf(pageId);
        for (AppBuilderPage other : others) {
            if (other.getId().equals(pageId)) continue;
            String raw = quietly("layout of page " + other.getId(), () -> draftLayout(other));
            if (raw == null) continue;
            Matcher m = LINK_IN_LAYOUT.matcher(raw);
            while (m.find()) {
                if (wanted.equals(m.group(1) != null ? m.group(1) : m.group(2))) return List.of(other.getId());
            }
        }
        return List.of();
    }

    /** The revision GET /pages/{id}/layout serves to the editor: draft, else active, else the latest. */
    private String draftLayout(AppBuilderPage page) {
        Integer target = page.getDraftVersion() != null ? page.getDraftVersion() : page.getActiveVersion();
        AppBuilderPageVersion version = target != null ? versionRepo.findByPageIdAndVersion(page.getId(), target) : null;
        if (version == null) version = versionRepo.findFirstByPageIdOrderByVersionDesc(page.getId());
        return version != null && version.getLayoutJson() != null ? version.getLayoutJson() : "{\"containers\":[]}";
    }

    /** Roles as /api/menu and /api/applications/mine read them: the authorities without the ROLE_ prefix. */
    private static Set<String> currentRoles() {
        Set<String> roles = new HashSet<>();
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getAuthorities() == null) return roles;
        for (GrantedAuthority a : auth.getAuthorities()) {
            String r = a.getAuthority();
            if (r != null) roles.add(r.startsWith("ROLE_") ? r.substring(5) : r);
        }
        return roles;
    }

    private static <T> T quietly(String what, java.util.function.Supplier<T> read) {
        try {
            return read.get();
        } catch (RuntimeException e) {
            log.info("Page check: {} not available, the rules that need it stay silent ({})", what, e.getMessage());
            return null;
        }
    }
}
