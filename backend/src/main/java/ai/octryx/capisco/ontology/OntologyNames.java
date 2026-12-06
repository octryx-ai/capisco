package ai.octryx.capisco.ontology;

import java.util.Locale;
import java.util.regex.Pattern;

/** Names in the ontology: plain SQL identifiers for columns and tables, slugs for keys, readable labels. */
public final class OntologyNames {

    private static final Pattern COLUMN = Pattern.compile("[A-Za-z_][A-Za-z0-9_]{0,127}");
    private static final Pattern TABLE = Pattern.compile("[A-Za-z_][A-Za-z0-9_]{0,127}(\\.[A-Za-z_][A-Za-z0-9_]{0,127})?");
    private static final Pattern KEY = Pattern.compile("[a-z][a-z0-9_-]{0,59}");

    private OntologyNames() {
    }

    /** A column name the runtime may put into SQL: letters, digits and underscores only. */
    public static boolean isColumn(String name) {
        return name != null && COLUMN.matcher(name).matches();
    }

    /** A table name, optionally with its schema. */
    public static boolean isTable(String name) {
        return name != null && TABLE.matcher(name).matches();
    }

    public static boolean isKey(String key) {
        return key != null && KEY.matcher(key).matches();
    }

    /** "Order Items" or "order-items" becomes "order_items"; never empty. */
    public static String slug(String text) {
        String s = text == null ? "" : text.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "_")
                .replaceAll("^_+|_+$", "");
        if (s.isEmpty() || !Character.isLetter(s.charAt(0))) s = "x_" + s;
        return s.length() > 60 ? s.substring(0, 60) : s;
    }

    /** "order_items" becomes "Order items". */
    public static String label(String name) {
        String words = name == null ? "" : name.replaceAll("([a-z])([A-Z])", "$1 $2").replace('_', ' ').trim();
        if (words.isEmpty()) return "";
        return Character.toUpperCase(words.charAt(0)) + words.substring(1).toLowerCase(Locale.ROOT);
    }

    /** The table without its schema. */
    public static String bareTable(String table) {
        if (table == null) return "";
        int dot = table.lastIndexOf('.');
        return dot < 0 ? table : table.substring(dot + 1);
    }

    /** English singular of a table-like word: "categories" to "category", "boxes" to "box", "warehouses" to "warehouse". */
    public static String singular(String word) {
        String w = word.toLowerCase(Locale.ROOT);
        if (w.endsWith("ies") && w.length() > 4) return w.substring(0, w.length() - 3) + "y";
        if (w.matches(".*(sses|xes|zes|ches|shes)$")) return w.substring(0, w.length() - 2);
        if (w.endsWith("s") && !w.endsWith("ss") && w.length() > 2) return w.substring(0, w.length() - 1);
        return w;
    }

    /** English plural of a word: "category" to "categories", "box" to "boxes", "order" to "orders". */
    public static String plural(String word) {
        String w = word.toLowerCase(Locale.ROOT);
        if (w.endsWith("y") && w.length() > 1 && "aeiou".indexOf(w.charAt(w.length() - 2)) < 0) {
            return w.substring(0, w.length() - 1) + "ies";
        }
        if (w.matches(".*(s|x|z|ch|sh)$")) return w + "es";
        return w + "s";
    }
}
