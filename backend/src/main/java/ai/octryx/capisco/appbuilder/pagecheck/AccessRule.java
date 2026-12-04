package ai.octryx.capisco.appbuilder.pagecheck;

import java.util.List;
import java.util.regex.Pattern;

/**
 * {@code noAccess}: neither a menu entry nor a link from another page leads to the page, so a broken query on it can
 * stay unnoticed. Only a hint, since a detail page opened from a link is a correct design.
 */
final class AccessRule {

    private AccessRule() {
    }

    private static final Pattern NOT_ADDRESS = Pattern.compile("[^a-z0-9]+");
    private static final Pattern EDGE_HYPHENS = Pattern.compile("^-+|-+\\z");
    private static final Pattern TRAILING_SLASHES = Pattern.compile("/+\\z");

    /** slugify() of the builder (slug.ts): how a page name becomes the last segment of its address. */
    static String slugify(String name) {
        String s = Js.lower(Js.trim(name == null ? "" : name))
                .replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss");
        s = EDGE_HYPHENS.matcher(NOT_ADDRESS.matcher(s).replaceAll("-")).replaceAll("");
        return s.isEmpty() ? "page" : s;
    }

    /**
     * Whether a menu path leads to the page, by readable address or {@code /appbuilder/<id>/view}. The context
     * builder uses it to skip the search for linking pages.
     */
    static boolean menuLeadsTo(PageCheckContext.PageInfo page, List<String> paths) {
        String slug = page.slug() != null && !page.slug().isEmpty() ? page.slug()
                : page.name() != null && !page.name().isEmpty() ? page.name() : "";
        String address = slugify(slug);
        for (String path : paths) {
            String p = path == null ? "" : path;
            String clean = TRAILING_SLASHES.matcher(p.split("\\?", -1)[0]).replaceFirst("");
            if (clean.equals("/appbuilder/" + page.id() + "/view")) return true;
            String last = clean.substring(clean.lastIndexOf('/') + 1);
            if (!last.isEmpty() && last.equals(address)) return true;
        }
        return false;
    }

    static void check(CheckInput in, List<Finding> out) {
        PageCheckContext ctx = in.context();
        PageCheckContext.PageInfo page = ctx.thisPage();
        if (page == null || ctx.menuPaths() == null || ctx.linkedFrom() == null) return;
        if (menuLeadsTo(page, ctx.menuPaths())) return;

        long self = page.id() == null ? 0 : page.id();
        boolean linked = ctx.linkedFrom().stream().anyMatch(id -> (id == null ? 0 : id) != self);
        if (linked) return;

        out.add(Finding.forPage("noAccess", Finding.HINT, "noAccess:" + page.id(), "pageCheck.static.noWayIn",
                Finding.values("page", page.name() != null ? page.name() : String.valueOf(page.id())), null));
    }
}
