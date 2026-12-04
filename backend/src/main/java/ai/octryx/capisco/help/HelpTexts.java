package ai.octryx.capisco.help;

import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.translate.TextSegments;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Attribute;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.nodes.Node;
import org.jsoup.nodes.TextNode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * The translatable texts of a help page and how a translation goes back into it. The English HTML is the only structure
 * there is.
 */
public final class HelpTexts {

    /** Where the title of a page stands among its texts. */
    public static final String TITLE = "title";

    /** Elements that end a unit - the text before and after them does not belong to one sentence. */
    private static final Set<String> BLOCKS = Set.of("p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "ul", "ol",
            "blockquote", "div", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "hr", "pre");
    /** Never translated, and in the middle of a sentence one marker: inline code, an image, a line break. */
    private static final Set<String> OPAQUE = Set.of("code", "img", "br");
    /** Attributes that are text for a reader. */
    private static final List<String> TEXT_ATTRIBUTES = List.of("alt", "title");

    private HelpTexts() {
    }

    /** One translatable text: where it stands (its id) and its English source. */
    public record Text(String location, String source) {}

    /** A unit and the places it goes back to: text nodes (null = a piece without text), or an attribute. */
    private record Unit(String location, String source, List<TextNode> slots, Element owner, String attribute) {}

    /** The id of a text: its fingerprint, so equal English text has the same key everywhere. */
    static String id(String prefix, String source) {
        return prefix + TranslationStatus.hash(source).substring(0, 12);
    }

    // ------------------------------------------------------------------ Cutting

    /** The texts of a page in reading order, title first; texts without letters (numbers, signs) are left out. */
    public static List<Text> texts(String title, String html) {
        List<Text> out = new ArrayList<>();
        if (title != null && !title.isBlank()) out.add(new Text(TITLE, title.strip()));
        if (html != null) for (Unit u : units(parse(html))) out.add(new Text(u.location(), u.source()));
        return out;
    }

    /** location -> English text, in reading order (each location once). */
    public static Map<String, String> byLocation(List<Text> texts) {
        Map<String, String> out = new LinkedHashMap<>();
        for (Text t : texts) out.putIfAbsent(t.location(), t.source());
        return out;
    }

    private static Document parse(String html) {
        Document doc = Jsoup.parseBodyFragment(html);
        doc.outputSettings().prettyPrint(false);
        return doc;
    }

    private static List<Unit> units(Document doc) {
        List<Unit> out = new ArrayList<>();
        Cutter cutter = new Cutter(out);
        cutter.walk(doc.body());
        cutter.flush();
        return out;
    }

    /** Walks the HTML once and collects the units. */
    private static final class Cutter {
        private final List<Unit> out;
        private List<TextNode> slots = new ArrayList<>();

        Cutter(List<Unit> out) {
            this.out = out;
            slots.add(null);
        }

        void walk(Node node) {
            for (Node child : node.childNodes()) {
                if (child instanceof TextNode text) {
                    text(text);
                } else if (child instanceof Element e) {
                    element(e);
                }
            }
        }

        private void element(Element e) {
            String tag = e.normalName();
            for (String attribute : TEXT_ATTRIBUTES) {
                String value = e.attr(attribute).strip();
                if (hasLetters(value) && !TextSegments.hasMarker(value)) {
                    out.add(new Unit(id("a", value), value, List.of(), e, attribute));
                }
            }
            if (BLOCKS.contains(tag)) {
                flush();
                if (!"pre".equals(tag)) walk(e); // pre: code, not translated
                flush();
            } else if (OPAQUE.contains(tag)) {
                // A marker of its own, even at the start of a sentence: "{{1}} is the value" keeps its context.
                slots.add(null);
            } else {
                boundary();
                walk(e);
                boundary();
            }
        }

        private void text(TextNode text) {
            if (current() != null) slots.add(null); // cannot happen after parsing - two texts are split by a tag
            slots.set(slots.size() - 1, text);
        }

        /** Formatting begins or ends: a new piece, unless the current one is still empty. */
        private void boundary() {
            if (current() != null) slots.add(null);
        }

        private TextNode current() {
            return slots.get(slots.size() - 1);
        }

        void flush() {
            List<TextNode> unit = slots;
            slots = new ArrayList<>();
            slots.add(null);
            // Trailing empty pieces carry nothing (the tags after the last word).
            while (unit.size() > 1 && unit.get(unit.size() - 1) == null) unit.remove(unit.size() - 1);
            List<String> pieces = new ArrayList<>();
            boolean letters = false;
            for (TextNode t : unit) {
                String piece = t == null ? "" : t.getWholeText();
                if (TextSegments.hasMarker(piece)) return; // a text that itself looks like a marker stays English
                letters |= hasLetters(piece);
                pieces.add(piece);
            }
            if (!letters) return;
            String source = TextSegments.join(pieces).strip();
            out.add(new Unit(id("b", source), source, unit, null, null));
        }
    }

    static boolean hasLetters(String text) {
        return text != null && text.codePoints().anyMatch(Character::isLetter);
    }

    // ------------------------------------------------------------------ Putting back

    /** A page in one language: how many of its texts are translated. */
    public record Assembled(String title, String html, int translated, int total) {
        public boolean complete() {
            return translated == total;
        }
    }

    /**
     * The English page with the translated texts put in. {@code translations} is location -> translated text; a text
     * without a fitting translation stays English.
     */
    public static Assembled assemble(String title, String html, Map<String, String> translations) {
        int total = 0, translated = 0;
        String outTitle = title;
        if (title != null && !title.isBlank()) {
            total++;
            String t = translations.get(TITLE);
            if (t != null && !t.isBlank()) {
                outTitle = t.strip();
                translated++;
            }
        }
        if (html == null || html.isBlank()) return new Assembled(outTitle, html, translated, total);
        Document doc = parse(html);
        for (Unit u : units(doc)) {
            total++;
            String t = translations.get(u.location());
            if (t != null && put(u, t)) translated++;
        }
        String out = doc.body().html();
        if (!skeleton(out).equals(skeleton(html))) return new Assembled(title, html, 0, total);
        return new Assembled(outTitle, out, translated, total);
    }

    /** Puts one translation into its places; false (and nothing changed) if it does not fit. */
    private static boolean put(Unit u, String translation) {
        if (u.attribute() != null) {
            if (translation.isBlank() || TextSegments.hasMarker(translation)) return false;
            u.owner().attr(u.attribute(), translation.strip());
            return true;
        }
        if (!TextSegments.fits(u.source(), translation)) return false;
        List<String> pieces = TextSegments.split(translation);
        List<String> source = TextSegments.split(u.source());
        for (int i = 0; i < u.slots().size(); i++) {
            TextNode node = u.slots().get(i);
            if (node == null) continue;
            if (source.get(i).isBlank()) continue; // a piece of only spaces stays as it was
            node.text(keepSpaces(node.getWholeText(), pieces.get(i), i == 0, i == u.slots().size() - 1));
        }
        return true;
    }

    /**
     * The translator trims the whole text, so the spaces at its very start and end come from the HTML: "Set "
     * before a code element keeps its space. Spaces inside (around a marker) are the translator's - a translated
     * piece may rightly lose one, as in "{{2}}." after a bold word.
     */
    static String keepSpaces(String original, String translated, boolean first, boolean last) {
        String t = translated;
        if (first) t = leading(original) + t.stripLeading();
        if (last) t = t.stripTrailing() + trailing(original);
        return t;
    }

    private static String leading(String s) {
        int i = 0;
        while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++;
        return s.substring(0, i);
    }

    private static String trailing(String s) {
        int i = s.length();
        while (i > 0 && Character.isWhitespace(s.charAt(i - 1))) i--;
        return s.substring(i);
    }

    // ------------------------------------------------------------------ Structure

    /**
     * Everything of a page except its readable text: every element with its attributes (alt and title left out),
     * and the full text of code. Two pages with the same skeleton differ only in what a translation may change.
     */
    public static List<String> skeleton(String html) {
        List<String> out = new ArrayList<>();
        if (html == null) return out;
        for (Element e : parse(html).body().getAllElements()) {
            if (e.normalName().equals("body")) continue;
            Map<String, String> attributes = new TreeMap<>();
            for (Attribute a : e.attributes()) if (!TEXT_ATTRIBUTES.contains(a.getKey())) attributes.put(a.getKey(), a.getValue());
            String code = e.normalName().equals("code") || e.normalName().equals("pre") ? "=" + e.wholeText() : "";
            out.add(e.normalName() + attributes + code);
        }
        return out;
    }

    // ------------------------------------------------------------------ Following an edit

    /**
     * Which English texts of the last published version became which of the new one - so their translations move along
     * and show "source changed" instead of disappearing. Equal texts are matched first (longest common sequence);
     * between two matches an old and a new text are paired when they are alike, or when exactly one of each is left
     * there (one paragraph rewritten).
     */
    public static Map<String, String> edits(List<Text> before, List<Text> after) {
        List<Text> old = before.stream().filter(t -> !TITLE.equals(t.location())).toList();
        List<Text> fresh = after.stream().filter(t -> !TITLE.equals(t.location())).toList();
        int n = old.size(), m = fresh.size();
        int[][] lcs = new int[n + 1][m + 1];
        for (int i = n - 1; i >= 0; i--) {
            for (int j = m - 1; j >= 0; j--) {
                lcs[i][j] = old.get(i).location().equals(fresh.get(j).location()) ? lcs[i + 1][j + 1] + 1
                        : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
            }
        }
        Map<String, String> moves = new LinkedHashMap<>();
        Set<String> kept = new HashSet<>();
        for (Text t : fresh) kept.add(t.location());
        List<Text> oldGap = new ArrayList<>();
        List<Text> newGap = new ArrayList<>();
        int i = 0, j = 0;
        while (i < n || j < m) {
            if (i < n && j < m && old.get(i).location().equals(fresh.get(j).location())) {
                pair(oldGap, newGap, kept, moves);
                i++;
                j++;
            } else if (j < m && (i == n || lcs[i][j + 1] >= lcs[i + 1][j])) {
                newGap.add(fresh.get(j++));
            } else {
                oldGap.add(old.get(i++));
            }
        }
        pair(oldGap, newGap, kept, moves);
        return moves;
    }

    private static void pair(List<Text> oldGap, List<Text> newGap, Set<String> kept, Map<String, String> moves) {
        boolean single = oldGap.size() == 1 && newGap.size() == 1;
        int from = 0;
        for (Text added : newGap) {
            for (int k = from; k < oldGap.size(); k++) {
                Text removed = oldGap.get(k);
                // An old text that is still somewhere on the page keeps its own key; texts and alt texts do not mix.
                if (kept.contains(removed.location()) || removed.location().charAt(0) != added.location().charAt(0)) continue;
                if (single || alike(removed.source(), added.source())) {
                    moves.putIfAbsent(removed.location(), added.location());
                    from = k + 1;
                    break;
                }
            }
        }
        oldGap.clear();
        newGap.clear();
    }

    /** At least a third of the words in common. */
    static boolean alike(String a, String b) {
        Set<String> x = words(a), y = words(b);
        if (x.isEmpty() || y.isEmpty()) return false;
        Set<String> common = new HashSet<>(x);
        common.retainAll(y);
        Set<String> all = new HashSet<>(x);
        all.addAll(y);
        return common.size() * 3 >= all.size();
    }

    private static Set<String> words(String text) {
        Set<String> out = new HashSet<>();
        for (String w : text.replaceAll("\\{\\{\\d+}}", " ").toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{N}]+")) {
            if (!w.isEmpty()) out.add(w);
        }
        return out;
    }
}
