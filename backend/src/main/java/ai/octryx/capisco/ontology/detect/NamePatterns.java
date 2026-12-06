package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.OntologyNames;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Columns whose name points at another table: {@code customer_id} at {@code customers}, {@code productCode} at
 * {@code product}, {@code billing_account_id} at {@code shop_accounts}. Prefixes on either side are ignored.
 */
public final class NamePatterns {

    private static final Pattern SNAKE = Pattern.compile("(.+?)_(id|key|code|no|ref)", Pattern.CASE_INSENSITIVE);
    private static final Pattern CAMEL = Pattern.compile("([a-z][a-zA-Z0-9]*?)(Id|ID|Key|Code)");

    private NamePatterns() {
    }

    /** The noun a reference column names ("customer" for customer_id), or null when it names none. */
    public static String referencedNoun(String column) {
        Matcher snake = SNAKE.matcher(column);
        if (snake.matches()) return snake.group(1).toLowerCase(Locale.ROOT);
        Matcher camel = CAMEL.matcher(column);
        if (camel.matches()) return camel.group(1).replaceAll("([a-z])([A-Z])", "$1_$2").toLowerCase(Locale.ROOT);
        return null;
    }

    /** Does the noun name the table, singular or plural, with or without a prefix on either side? */
    public static boolean names(String noun, String table) {
        if (noun == null || noun.length() < 2) return false;
        for (String a : tails(noun)) {
            for (String b : tails(OntologyNames.bareTable(table).toLowerCase(Locale.ROOT))) {
                if (a.equals(b) || OntologyNames.singular(a).equals(OntologyNames.singular(b))) return true;
            }
        }
        return false;
    }

    /** "shop_order_items" gives shop_order_items, order_items and items. */
    private static List<String> tails(String name) {
        List<String> out = new ArrayList<>();
        String rest = name;
        while (true) {
            if (rest.length() >= 2) out.add(rest);
            int cut = rest.indexOf('_');
            if (cut < 0) return out;
            rest = rest.substring(cut + 1);
        }
    }
}
