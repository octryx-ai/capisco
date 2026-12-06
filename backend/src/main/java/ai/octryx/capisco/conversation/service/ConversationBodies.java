package ai.octryx.capisco.conversation.service;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.safety.Safelist;

/**
 * Cleans message HTML before it is stored: formatting and links stay, scripts, styles, forms and every external
 * resource (images included) go. The plain text is derived from the HTML when a message brings none.
 */
public final class ConversationBodies {

    /** Text bodies are capped; longer bodies belong into an attachment. */
    public static final int MAX_TEXT = 200_000;

    private static final String BASE_URI = "https://capisco.invalid/";
    private static final Safelist SAFELIST = new Safelist()
            .addTags("p", "br", "div", "span", "b", "strong", "i", "em", "u", "s", "code", "pre", "blockquote",
                    "ul", "ol", "li", "a", "table", "thead", "tbody", "tr", "th", "td", "hr", "h1", "h2", "h3", "h4")
            .addAttributes("a", "href")
            .addProtocols("a", "href", "http", "https", "mailto")
            .addEnforcedAttribute("a", "rel", "noopener noreferrer nofollow")
            .addAttributes("td", "colspan", "rowspan")
            .addAttributes("th", "colspan", "rowspan");

    private ConversationBodies() {
    }

    public static String sanitize(String html) {
        if (html == null || html.isBlank()) return null;
        return clip(Jsoup.clean(html, BASE_URI, SAFELIST, new Document.OutputSettings().prettyPrint(false)));
    }

    /** The given text, else the visible text of the HTML. */
    public static String text(String text, String html) {
        if (text != null && !text.isBlank()) return clip(text);
        if (html == null || html.isBlank()) return "";
        Document doc = Jsoup.parse(html);
        doc.outputSettings().prettyPrint(false);
        return clip(doc.wholeText().strip());
    }

    private static String clip(String text) {
        return text != null && text.length() > MAX_TEXT ? text.substring(0, MAX_TEXT) : text;
    }
}
