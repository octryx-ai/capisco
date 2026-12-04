package ai.octryx.capisco.security;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Attribute;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.nodes.Node;
import org.jsoup.nodes.TextNode;
import org.jsoup.parser.Parser;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Rebuilds an uploaded SVG from an allow-list of drawing elements and attributes. Scripts, handlers, animation,
 * links, foreign content, comments and every reference other than a local "#id" are dropped.
 */
public final class SvgAllowList {

    private static final Set<String> ELEMENTS = Set.of("svg", "g", "defs", "symbol", "use", "title", "desc", "path", "rect",
            "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan", "textpath", "lineargradient",
            "radialgradient", "stop", "clippath", "mask", "pattern");

    private static final Set<String> ATTRIBUTES = Set.of("id", "class", "viewbox", "width", "height", "x", "y", "x1", "y1", "x2",
            "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "d", "points", "fill", "fill-opacity", "fill-rule", "stroke",
            "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit",
            "stroke-dasharray", "stroke-dashoffset", "opacity", "transform", "gradienttransform", "gradientunits",
            "spreadmethod", "offset", "stop-color", "stop-opacity", "clip-path", "clip-rule", "clippathunits", "mask",
            "maskunits", "maskcontentunits", "patternunits", "patterncontentunits", "patterntransform", "font-family",
            "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline", "letter-spacing", "dx", "dy",
            "textlength", "lengthadjust", "preserveaspectratio", "xmlns", "xmlns:xlink", "version", "href",
            "xlink:href", "style", "visibility", "display", "color", "xml:space");

    private static final Pattern URL = Pattern.compile("url\\s*\\(\\s*(['\"]?)([^)'\"]*)\\1\\s*\\)", Pattern.CASE_INSENSITIVE);

    private SvgAllowList() {
    }

    /** The cleaned SVG text; IllegalArgumentException for a file that is no SVG or declares a DOCTYPE/entities. */
    public static String clean(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.contains("<!doctype") || lower.contains("<!entity")) {
            throw new IllegalArgumentException("An SVG with DOCTYPE or entity declarations is not accepted");
        }
        Document doc = Jsoup.parse(text, "", Parser.xmlParser());
        List<Element> roots = new ArrayList<>();
        for (Element e : doc.children()) roots.add(e);
        if (roots.size() != 1 || !"svg".equals(local(roots.get(0)))) throw new IllegalArgumentException("The file is not an SVG image");
        Element svg = roots.get(0);
        clean(svg);
        if (!svg.hasAttr("xmlns")) svg.attr("xmlns", "http://www.w3.org/2000/svg");
        Document out = new Document("");
        out.outputSettings().syntax(Document.OutputSettings.Syntax.xml).prettyPrint(false).charset(StandardCharsets.UTF_8);
        out.appendChild(svg.clone());
        return out.html();
    }

    private static void clean(Element element) {
        for (Attribute a : new ArrayList<>(element.attributes().asList())) {
            if (!allowed(a)) element.removeAttr(a.getKey());
        }
        for (Node child : new ArrayList<>(element.childNodes())) {
            if (child instanceof Element e) {
                if (ELEMENTS.contains(local(e))) clean(e);
                else e.remove();
            } else if (!(child instanceof TextNode)) {
                child.remove();
            }
        }
    }

    private static boolean allowed(Attribute a) {
        String name = a.getKey().toLowerCase(Locale.ROOT);
        String value = a.getValue() == null ? "" : a.getValue();
        String v = value.toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
        if (name.startsWith("on") || !ATTRIBUTES.contains(name)) return false;
        if (name.equals("href") || name.equals("xlink:href")) return value.trim().startsWith("#");
        if (v.contains("javascript:") || v.contains("data:") || v.contains("expression(") || v.contains("@import")) return false;
        Matcher m = URL.matcher(value);
        while (m.find()) {
            if (!m.group(2).trim().startsWith("#")) return false;
        }
        return true;
    }

    private static String local(Element e) {
        String n = e.tagName().toLowerCase(Locale.ROOT);
        int colon = n.indexOf(':');
        return colon >= 0 ? n.substring(colon + 1) : n;
    }
}
