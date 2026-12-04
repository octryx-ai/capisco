package ai.octryx.capisco.tenant;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Depth-aware SQL text helpers for {@link TenantWriteGuard}; only depth 0 counts as top level. */
final class SqlWriteText {

    private SqlWriteText() {
    }

    /** How many question marks stand BEFORE this position - i.e. which parameter is it? */
    static int countPlaceholders(String sql, int[] depth, int until) {
        int count = 0;
        for (int i = 0; i < until && i < sql.length(); i++) {
            if (sql.charAt(i) == '?' && depth[i] >= 0) {
                count++;
            }
        }
        return count;
    }


    /** First word of the statement, in upper case; comments are skipped. */
    static String firstWord(String sql) {
        int i = 0;
        while (i < sql.length()) {
            char c = sql.charAt(i);
            if (Character.isWhitespace(c) || c == '(') {
                i++;
            } else if (c == '-' && i + 1 < sql.length() && sql.charAt(i + 1) == '-') {
                while (i < sql.length() && sql.charAt(i) != '\n') i++;
            } else if (c == '/' && i + 1 < sql.length() && sql.charAt(i + 1) == '*') {
                int endPos = sql.indexOf("*/", i + 2);
                i = endPos < 0 ? sql.length() : endPos + 2;
            } else {
                break;
            }
        }
        int start = i;
        while (i < sql.length() && (Character.isLetter(sql.charAt(i)) || sql.charAt(i) == '_')) i++;
        return sql.substring(start, i).toUpperCase(Locale.ROOT);
    }

    /** First match from {@code since} onwards that stands on the top level. */
    static Matcher atTopLevel(String sql, Pattern pattern, int since, int[] depth) {
        Matcher m = pattern.matcher(sql);
        int of = Math.max(since, 0);
        while (of < sql.length() && m.find(of)) {
            if (depth[m.start()] == 0) {
                return m;
            }
            of = m.start() + 1;
        }
        return null;
    }

    /** Next occurrence of the character on the top level, or -1. */
    static int nextChar(String sql, int[] depth, int since, char ch) {
        for (int i = Math.max(since, 0); i < sql.length(); i++) {
            if (sql.charAt(i) == ch && depth[i] == 0) {
                return i;
            }
        }
        return -1;
    }

    /** Closing parenthesis for the one at {@code openIdx}, or -1. */
    static int matchingParen(String sql, int[] depth, int openIdx) {
        if (openIdx < 0 || openIdx >= sql.length()) return -1;
        int level = depth[openIdx];
        for (int i = openIdx + 1; i < sql.length(); i++) {
            if (sql.charAt(i) == ')' && depth[i] == level) {
                return i;
            }
        }
        return -1;
    }

    /**
     * Splits the content of a parenthesis at the commas of its own level.
     * Commas in nested parentheses ({@code COALESCE(a, b)}) do not separate.
     */
    static List<int[]> partsAtLevel(String sql, int[] depth, int openIdx, int closeIdx) {
        int level = depth[openIdx] + 1;
        List<int[]> parts = new ArrayList<>();
        int start = openIdx + 1;
        for (int i = start; i < closeIdx; i++) {
            if (sql.charAt(i) == ',' && depth[i] == level) {
                parts.add(new int[]{start, i});
                start = i + 1;
            }
        }
        parts.add(new int[]{start, closeIdx});
        return parts;
    }

    /** End of the expression: next comma of the top level, otherwise {@code end}. */
    static int nextCommaAtLevel(String sql, int[] depth, int since, int endPos) {
        for (int i = since; i < endPos && i < sql.length(); i++) {
            if (sql.charAt(i) == ',' && depth[i] == 0) {
                return i;
            }
        }
        return endPos;
    }
}
