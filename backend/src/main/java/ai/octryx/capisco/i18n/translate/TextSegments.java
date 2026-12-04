package ai.octryx.capisco.i18n.translate;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A text that is cut into pieces by formatting - "Click {{1}}Save{{2}} to continue", where the pieces between the
 * numbered markers are the texts of the help page's HTML (bold, link, inline code start or end at a marker). The model
 * translates the whole sentence, so the words can find their natural order; the markers say where the pieces go back
 * into the HTML.
 */
public final class TextSegments {

    private static final Pattern MARKER = Pattern.compile("\\{\\{(\\d+)}}");

    private TextSegments() { }

    public static String marker(int n) {
        return "{{" + n + "}}";
    }

    /** The pieces joined by {{1}} .. {{n-1}}. */
    public static String join(List<String> pieces) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < pieces.size(); i++) {
            if (i > 0) s.append(marker(i));
            s.append(pieces.get(i));
        }
        return s.toString();
    }

    /** True if a text already contains something that looks like a marker - it cannot be cut safely. */
    public static boolean hasMarker(String text) {
        return text != null && MARKER.matcher(text).find();
    }

    /** The pieces of a text, or null if its markers are not exactly {{1}} .. {{n}} in this order. */
    public static List<String> split(String text) {
        if (text == null) return null;
        List<String> pieces = new ArrayList<>();
        Matcher m = MARKER.matcher(text);
        int at = 0;
        int expected = 1;
        while (m.find()) {
            if (!String.valueOf(expected).equals(m.group(1))) return null;
            pieces.add(text.substring(at, m.start()));
            at = m.end();
            expected++;
        }
        pieces.add(text.substring(at));
        return pieces;
    }

    /**
     * A translation fits its source: same markers in the same order, a piece without words stays without words and
     * a piece with words keeps some.
     */
    public static boolean fits(String source, String translation) {
        if (translation == null || translation.isBlank()) return false;
        List<String> from = split(source);
        List<String> to = split(translation);
        if (from == null || to == null || from.size() != to.size()) return false;
        for (int i = 0; i < from.size(); i++) {
            boolean hadText = !from.get(i).isBlank();
            boolean hasText = !to.get(i).isBlank();
            if (hadText != hasText) return false;
        }
        return true;
    }
}
