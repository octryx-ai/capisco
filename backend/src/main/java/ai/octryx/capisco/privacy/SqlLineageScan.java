package ai.octryx.capisco.privacy;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static ai.octryx.capisco.privacy.SqlLineage.normal;

/** The text scanning behind {@link SqlLineage}: read tables, select-list spans and parenthesis depths. */
final class SqlLineageScan {

    private SqlLineageScan() {
    }

    static final String NAME = "\"[^\"]+\"|[A-Za-z_][A-Za-z0-9_$]*";
    static final Pattern DOTTED = Pattern.compile("(?:" + NAME + ")(?:\\s*\\.\\s*(?:" + NAME + "|\\*))*");
    static final Pattern FROM_OR_JOIN = Pattern.compile("\\b(from|join)\\b", Pattern.CASE_INSENSITIVE);
    static final Pattern SELECT = Pattern.compile("\\bselect\\b", Pattern.CASE_INSENSITIVE);
    static final Pattern ARRAY_JOIN = Pattern.compile("\\barray\\s+join\\b", Pattern.CASE_INSENSITIVE);
    static final Pattern ARRAY_JOIN_END = Pattern.compile(
            "\\b(where|prewhere|group|order|limit|union|having|settings|format|join|left|inner|cross|full|right|array)\\b",
            Pattern.CASE_INSENSITIVE);
    static final Pattern LIST_END = Pattern.compile(
            "\\b(from|where|group|order|limit|union|intersect|except|having|window|settings|format|offset|fetch|qualify)\\b",
            Pattern.CASE_INSENSITIVE);

    /** Words that are never a column or an alias. */
    static final Set<String> KEYWORDS = Set.of("select", "from", "where", "join", "inner", "outer", "left", "right",
            "full", "cross", "natural", "on", "using", "group", "by", "order", "limit", "offset", "union", "all", "intersect",
            "except", "having", "window", "as", "and", "or", "not", "null", "true", "false", "case", "when", "then", "else",
            "end", "distinct", "is", "in", "like", "ilike", "between", "interval", "exists", "any", "some", "asc", "desc",
            "nulls", "first", "last", "over", "partition", "filter", "within", "lateral", "final", "sample", "prewhere",
            "array", "global", "semi", "anti", "asof", "settings", "format", "fetch", "next", "rows", "row", "only",
            "with", "recursive", "values", "qualify", "tablesample", "escape", "similar", "to", "at", "time", "zone",
            "date", "timestamp", "current_date", "current_timestamp", "current_time", "localtimestamp", "leading",
            "trailing", "both", "unnest", "default", "collate");

    /** Spans [start, end, depth] of the item lists of ClickHouse ARRAY JOIN clauses. */
    static List<int[]> arrayJoinLists(String text, int[] depth) {
        return spans(text, depth, ARRAY_JOIN, ARRAY_JOIN_END);
    }

    /** Collects the tables read by FROM and JOIN and the aliases they go by ("" for a subquery). */
    static void readTables(String text, int[] depth, Map<String, String> aliases, Set<String> tables) {
        Matcher m = FROM_OR_JOIN.matcher(text);
        while (m.find()) {
            if (m.group(1).equalsIgnoreCase("from") && !ownsSelect(text, depth, m.start())) {
                continue; // EXTRACT(YEAR FROM ts), SUBSTRING(x FROM 2), TRIM(BOTH ' ' FROM x)
            }
            int pos = m.end();
            boolean more = true;
            while (more) {
                pos = items(text, depth, pos, aliases, tables);
                more = false;
                if (m.group(1).equalsIgnoreCase("from")) {
                    int next = skipWs(text, pos);
                    if (next < text.length() && text.charAt(next) == ',' && depth[next] == depth[m.start()]) {
                        pos = next + 1;
                        more = true;
                    }
                }
            }
        }
    }

    /** One FROM/JOIN item (table [AS] alias, or (subquery) [AS] alias); returns the position after it. */
    static int items(String text, int[] depth, int pos, Map<String, String> aliases, Set<String> tables) {
        int p = skipWs(text, pos);
        if (p >= text.length()) {
            return p;
        }
        String table = null;
        if (text.charAt(p) == '(') {
            int close = closing(text, p);
            if (close < 0) {
                return text.length();
            }
            p = close + 1;
            table = "";
        } else {
            Matcher d = DOTTED.matcher(text);
            d.region(p, text.length());
            if (!d.lookingAt()) {
                return p;
            }
            String name = d.group();
            if (KEYWORDS.contains(normal(name)) && !name.contains(".")) {
                return p; // LATERAL, UNNEST, ...
            }
            p = d.end();
            int after = skipWs(text, p);
            if (after < text.length() && text.charAt(after) == '(') {
                int close = closing(text, after);
                return close < 0 ? text.length() : close + 1; // a table function
            }
            table = normal(name);
            tables.add(table);
            aliases.put(table, table);
            String[] segs = table.split("\\.");
            aliases.putIfAbsent(segs[segs.length - 1], table);
        }
        int q = skipWs(text, p);
        Matcher word = Pattern.compile(NAME).matcher(text);
        word.region(q, text.length());
        if (word.lookingAt() && normal(word.group()).equals("as")) {
            q = skipWs(text, word.end());
            word.region(q, text.length());
        }
        if (word.lookingAt() && !KEYWORDS.contains(normal(word.group()))) {
            aliases.put(normal(word.group()), table);
            return word.end();
        }
        return p;
    }

    /** Is this FROM the FROM of a select in the same parentheses (and not EXTRACT(x FROM y))? */
    static boolean ownsSelect(String text, int[] depth, int at) {
        int d = depth[at];
        for (int i = at - 1; i >= 0; i--) {
            if (depth[i] < d) {
                return false;
            }
            if (depth[i] == d && (i == 0 || !Character.isLetterOrDigit(text.charAt(i - 1)))
                    && text.regionMatches(true, i, "select", 0, 6)
                    && (i + 6 >= text.length() || !Character.isLetterOrDigit(text.charAt(i + 6)))) {
                return true;
            }
        }
        return false;
    }

    /** Spans [start, end, depth] of all select lists. */
    static List<int[]> selectLists(String text, int[] depth) {
        return spans(text, depth, SELECT, LIST_END);
    }

    private static List<int[]> spans(String text, int[] depth, Pattern begin, Pattern finish) {
        List<int[]> out = new ArrayList<>();
        Matcher s = begin.matcher(text);
        while (s.find()) {
            int d = depth[s.start()];
            int start = s.end();
            int end = text.length();
            for (int i = start; i < text.length(); i++) {
                if (depth[i] < d) {
                    end = i;
                    break;
                }
            }
            Matcher e = finish.matcher(text);
            e.region(start, end);
            while (e.find()) {
                if (depth[e.start()] == d) {
                    end = e.start();
                    break;
                }
            }
            out.add(new int[]{start, end, d});
        }
        return out;
    }

    static List<String> splitTopLevel(String list) {
        List<String> parts = new ArrayList<>();
        int depth = 0;
        int start = 0;
        for (int i = 0; i < list.length(); i++) {
            char c = list.charAt(i);
            if (c == '(') {
                depth++;
            } else if (c == ')') {
                depth--;
            } else if (c == ',' && depth == 0) {
                parts.add(list.substring(start, i));
                start = i + 1;
            }
        }
        parts.add(list.substring(start));
        List<String> out = new ArrayList<>();
        for (String p : parts) {
            if (!p.isBlank()) {
                out.add(p.trim());
            }
        }
        return out;
    }

    static int[] depths(String text) {
        int[] t = new int[text.length()];
        int depth = 0;
        for (int i = 0; i < text.length(); i++) {
            if (text.charAt(i) == ')') {
                depth--;
            }
            t[i] = depth;
            if (text.charAt(i) == '(') {
                depth++;
            }
        }
        return t;
    }

    static int closing(String text, int open) {
        int depth = 0;
        for (int i = open; i < text.length(); i++) {
            if (text.charAt(i) == '(') {
                depth++;
            } else if (text.charAt(i) == ')' && --depth == 0) {
                return i;
            }
        }
        return -1;
    }

    static int skipWs(String text, int pos) {
        int p = pos;
        while (p < text.length() && Character.isWhitespace(text.charAt(p))) {
            p++;
        }
        return p;
    }
}
