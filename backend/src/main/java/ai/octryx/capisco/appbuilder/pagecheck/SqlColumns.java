package ai.octryx.capisco.appbuilder.pagecheck;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static ai.octryx.capisco.appbuilder.pagecheck.Js.WS;

/**
 * Port of sqlColumns.ts that reads the select list names of a query, reporting {@code complete = false} when unsure.
 * Not an SQL parser.
 */
public final class SqlColumns {

    private SqlColumns() {
    }

    /** The columns certainly returned (lower case), and whether that list is settled in full. */
    record Select(Set<String> columns, boolean complete) {
        static Select unknown() {
            return new Select(new LinkedHashSet<>(), false);
        }
    }

    /** Words that at the end of an expression are not a column name. */
    private static final Set<String> NOT_A_NAME = Set.of("end", "null", "true", "false", "asc", "desc", "distinct",
            "else", "then", "and", "or", "not", "is", "in", "like", "between");

    /** A name as SQL writes it - with or without quotes. */
    private static final String NAME = "\"?[A-Za-z_][A-Za-z0-9_$]*\"?";

    private static final Pattern WITH_AS =
            Pattern.compile("\\bas" + WS + "+(" + NAME + ")" + WS + "*\\z", Pattern.CASE_INSENSITIVE);
    private static final Pattern PLAIN_REF = Pattern.compile("^" + NAME + "(" + WS + "*\\." + WS + "*" + NAME + ")*\\z");
    private static final Pattern REF_WITH_NAME =
            Pattern.compile("^" + NAME + "(" + WS + "*\\." + WS + "*" + NAME + ")*" + WS + "+(" + NAME + ")\\z");
    private static final Pattern LEADING_DISTINCT =
            Pattern.compile("^" + WS + "*distinct" + WS + "+", Pattern.CASE_INSENSITIVE);
    /** A cast does not change the name: t.SCORE::INT is called "score". */
    private static final Pattern TRAILING_CAST =
            Pattern.compile("(" + WS + "*::" + WS + "*[A-Za-z_][A-Za-z0-9_ ]*(\\[\\])?)+" + WS + "*\\z");
    private static final Pattern STARTS_WITH_WITH = Pattern.compile("^" + WS + "*with\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern TABLE_STAR = Pattern.compile("\\." + WS + "*\\*\\z");
    private static final Pattern SELECT = Pattern.compile("\\bselect\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern FROM = Pattern.compile("\\bfrom\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern QUOTES = Pattern.compile("^\"|\"\\z");

    /** How deep the recursion into subqueries goes. */
    private static final int MAX_DEPTH = 5;

    /**
     * Blanks out comments and string literals without changing the length - parenthesis depth is computed over
     * indices, and a comma inside a comment or inside {@code 'a, b'} must not split the select list.
     */
    public static String withoutCommentsAndLiterals(String sql) {
        char[] out = sql.toCharArray();
        int n = out.length;
        int i = 0;
        while (i < n) {
            char a = sql.charAt(i);
            char b = i + 1 < n ? sql.charAt(i + 1) : '\0';
            if (a == '-' && b == '-') {
                while (i < n && sql.charAt(i) != '\n') out[i++] = ' ';
                continue;
            }
            if (a == '/' && b == '*') {
                out[i++] = ' ';
                out[i++] = ' ';
                while (i < n && !(sql.charAt(i) == '*' && i + 1 < n && sql.charAt(i + 1) == '/')) out[i++] = ' ';
                if (i < n) {
                    out[i++] = ' ';
                    out[i++] = ' ';
                }
                continue;
            }
            if (a == '\'') {
                out[i++] = ' ';
                while (i < n) {
                    if (sql.charAt(i) == '\'') {
                        // A doubled apostrophe is a character IN the string, not its end.
                        if (i + 1 < n && sql.charAt(i + 1) == '\'') {
                            out[i++] = ' ';
                            out[i++] = ' ';
                            continue;
                        }
                        out[i++] = ' ';
                        break;
                    }
                    out[i++] = ' ';
                }
                continue;
            }
            i++;
        }
        return new String(out);
    }

    /** The columns this query returns; placeholders in the text do no harm. */
    static Select of(String sql) {
        if (sql == null || Js.trim(sql).isEmpty()) return Select.unknown();
        return read(sql, MAX_DEPTH);
    }

    /**
     * Several queries as one view. A single unreadable query makes the whole view incomplete: a field sitting in the
     * unreadable one would otherwise wrongly count as "not returned".
     */
    static Select ofAll(Collection<String> sqls) {
        Set<String> columns = new LinkedHashSet<>();
        boolean complete = !sqls.isEmpty();
        for (String sql : sqls) {
            Select view = of(sql);
            columns.addAll(view.columns());
            if (!view.complete()) complete = false;
        }
        return new Select(columns, complete);
    }

    private static Select read(String sql, int depthLeft) {
        if (depthLeft <= 0) return Select.unknown();

        String text = withoutCommentsAndLiterals(sql);
        int[] depth = depths(text);

        // Common table expressions are not read: the select list sits in several places there.
        if (STARTS_WITH_WITH.matcher(text).find()) return Select.unknown();

        int select = keywordAt(text, depth, SELECT, 0, 0);
        if (select < 0) return Select.unknown();
        int from = keywordAt(text, depth, FROM, select + 6, 0);
        // Without a FROM the list runs to the end (e.g. "SELECT 1").
        int listEnd = from < 0 ? text.length() : from;

        Set<String> columns = new LinkedHashSet<>();
        boolean complete = true;

        for (String entry : splitOnCommas(text.substring(select + 6, listEnd))) {
            if (entry.equals("*")) {
                // "SELECT * FROM ( SELECT col, ... ) t": the list can be read off the subquery.
                int afterFrom = from < 0 ? -1 : Js.firstNonWhitespace(text.substring(from + 4));
                int paren = afterFrom < 0 ? -1 : from + 4 + afterFrom;
                if (paren >= 0 && text.charAt(paren) == '(') {
                    int close = toClosingParen(text, paren);
                    if (close > paren) {
                        Select inner = read(sql.substring(paren + 1, close), depthLeft - 1);
                        columns.addAll(inner.columns());
                        if (!inner.complete()) complete = false;
                        continue;
                    }
                }
                // "SELECT * FROM t": which columns the table has is not in the layout.
                complete = false;
                continue;
            }
            if (TABLE_STAR.matcher(entry).find()) {
                complete = false;
                continue;
            }
            String name = nameOf(entry);
            if (name == null) {
                // An expression without a recognisable name - the database names it, we do not know how.
                complete = false;
                continue;
            }
            columns.add(name);
        }
        return new Select(columns, complete);
    }

    /** Parenthesis depth at every position of the text. */
    private static int[] depths(String text) {
        int[] t = new int[text.length()];
        int depth = 0;
        for (int i = 0; i < text.length(); i++) {
            if (text.charAt(i) == ')') depth--;
            t[i] = depth;
            if (text.charAt(i) == '(') depth++;
        }
        return t;
    }

    /** First occurrence of a keyword at exactly this parenthesis depth. */
    private static int keywordAt(String text, int[] depth, Pattern word, int from, int atDepth) {
        if (from > text.length()) return -1;
        Matcher m = word.matcher(text);
        if (!m.find(from)) return -1;
        do {
            if (depth[m.start()] == atDepth) return m.start();
        } while (m.find());
        return -1;
    }

    /** Splits the select list at the commas of its own parenthesis depth. */
    private static List<String> splitOnCommas(String list) {
        int[] depth = depths(list);
        List<String> parts = new ArrayList<>();
        int start = 0;
        for (int i = 0; i < list.length(); i++) {
            if (list.charAt(i) == ',' && depth[i] == 0) {
                parts.add(list.substring(start, i));
                start = i + 1;
            }
        }
        parts.add(list.substring(start));
        List<String> out = new ArrayList<>();
        for (String p : parts) {
            String t = Js.trim(p);
            if (!t.isEmpty()) out.add(t);
        }
        return out;
    }

    /** Quotes removed, lower-cased - that is how it is compared. */
    private static String plain(String name) {
        return Js.lower(Js.trim(QUOTES.matcher(Js.trim(name)).replaceAll("")));
    }

    /** The name under which a select-list entry lands in the result, or null when it cannot be determined. */
    public static String nameOf(String entry) {
        String raw = Js.trim(LEADING_DISTINCT.matcher(entry).replaceFirst(""));

        Matcher as = WITH_AS.matcher(raw);
        if (as.find()) return plain(as.group(1));

        String withoutCast = Js.trim(TRAILING_CAST.matcher(raw).replaceAll(""));

        if (PLAIN_REF.matcher(withoutCast).find()) {
            String[] parts = withoutCast.split("\\.", -1);
            return plain(parts[parts.length - 1]);
        }

        Matcher ref = REF_WITH_NAME.matcher(withoutCast);
        if (ref.find()) {
            String last = plain(ref.group(2));
            // "CASE ... END" ends on a keyword, not on a name.
            if (!NOT_A_NAME.contains(last)) return last;
        }
        return null;
    }

    /** The parenthesis opening at {@code from}, and its counterpart. */
    private static int toClosingParen(String text, int from) {
        int depth = 0;
        for (int i = from; i < text.length(); i++) {
            if (text.charAt(i) == '(') depth++;
            else if (text.charAt(i) == ')') {
                depth--;
                if (depth == 0) return i;
            }
        }
        return -1;
    }
}
