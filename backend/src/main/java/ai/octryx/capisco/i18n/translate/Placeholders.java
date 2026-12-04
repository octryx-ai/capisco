package ai.octryx.capisco.i18n.translate;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * What a translation must leave untouched: i18next placeholders {{x}}, simple {x}, page bindings ${x}, printf %s and
 * HTML tags. A translation whose placeholders differ from the source would break the text at runtime, so it is not
 * used.
 */
final class Placeholders {

    private static final Pattern TOKEN = Pattern.compile("\\{\\{[^}]*}}|\\$\\{[^}]*}|\\{[A-Za-z0-9_.]+}|%[sd]|</?[A-Za-z][^>]*>");

    private Placeholders() { }

    static List<String> of(String text) {
        List<String> found = new ArrayList<>();
        if (text == null) return found;
        Matcher m = TOKEN.matcher(text);
        while (m.find()) found.add(m.group());
        Collections.sort(found);
        return found;
    }

    static boolean same(String source, String translation) {
        return translation != null && !translation.isBlank() && of(source).equals(of(translation));
    }
}
