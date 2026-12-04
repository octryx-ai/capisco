package ai.octryx.capisco.help;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.safety.Safelist;

import java.util.Set;
import java.util.regex.Pattern;

/**
 * Cleans the HTML that comes out of the help editor before it is stored. Help pages are written by administrators and
 * read by everyone, so the stored HTML must not be able to run anything in a reader's browser, even if the request did
 * not come from our editor.
 */
public final class HelpHtmlSanitizer {

    /** Only our own uploads: /api/help/assets/&lt;uuid&gt;, optionally under a base path such as /capisco. */
    private static final Pattern OWN_IMAGE = Pattern.compile(
            "^(/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*/api/help/assets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
    private static final Set<String> CALLOUTS = Set.of("info", "warning", "success");

    /**
     * Needed only so jsoup can tell a relative link from a bad one; it never
     * appears in the output (preserveRelativeLinks).
     */
    private static final String BASE_URI = "https://capisco.invalid/";

    private static final Safelist SAFELIST = new Safelist()
            .addTags("p", "br", "h2", "h3", "h4", "b", "strong", "i", "em", "u", "s", "code", "pre",
                    "blockquote", "ul", "ol", "li", "a", "img", "table", "thead", "tbody", "tr", "th", "td",
                    "hr", "div")
            .addAttributes("a", "href", "target")
            .addProtocols("a", "href", "https", "mailto")
            .addEnforcedAttribute("a", "rel", "noopener noreferrer")
            .addAttributes("img", "src", "alt")
            .addAttributes("th", "colspan", "rowspan")
            .addAttributes("td", "colspan", "rowspan")
            .addAttributes("ol", "start")
            .addAttributes("div", "data-callout", HelpRoleSections.ATTRIBUTE)
            .preserveRelativeLinks(true);

    private HelpHtmlSanitizer() {
    }

    public static String sanitize(String html) {
        if (html == null) return null;
        String cleaned = Jsoup.clean(html, BASE_URI, SAFELIST, new Document.OutputSettings().prettyPrint(false));
        // The safelist knows attribute names; the allowed VALUES below need a second look.
        Document doc = Jsoup.parseBodyFragment(cleaned);
        doc.outputSettings().prettyPrint(false);
        for (Element img : doc.select("img")) {
            if (!OWN_IMAGE.matcher(img.attr("src").trim()).matches()) img.remove();
        }
        for (Element link : doc.select("a")) {
            if (link.hasAttr("target") && !"_blank".equals(link.attr("target"))) link.removeAttr("target");
        }
        for (Element div : doc.select("div[data-callout]")) {
            if (!CALLOUTS.contains(div.attr("data-callout"))) div.removeAttr("data-callout");
        }
        for (Element div : doc.select("div[" + HelpRoleSections.ATTRIBUTE + "]")) {
            div.attr(HelpRoleSections.ATTRIBUTE, HelpRoleSections.normalize(div.attr(HelpRoleSections.ATTRIBUTE)));
        }
        for (Element ol : doc.select("ol[start]")) {
            if (!ol.attr("start").matches("\\d{1,6}")) ol.removeAttr("start");
        }
        for (Element cell : doc.select("td, th")) {
            for (String span : new String[]{"colspan", "rowspan"}) {
                if (cell.hasAttr(span) && !cell.attr(span).matches("[1-9]\\d?")) cell.removeAttr(span);
            }
        }
        return doc.body().html();
    }

    /** The visible text of the HTML, for search and snippets. */
    public static String plainText(String html) {
        if (html == null || html.isBlank()) return "";
        return Jsoup.parse(html).text();
    }
}
