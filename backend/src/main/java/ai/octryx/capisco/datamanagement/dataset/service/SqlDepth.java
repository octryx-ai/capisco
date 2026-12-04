package ai.octryx.capisco.datamanagement.dataset.service;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Parenthesis depth of SQL text, so keywords inside subqueries, strings and comments are not mistaken for top-level ones. */
final class SqlDepth {
    private SqlDepth() {
    }

    /** For every position the parenthesis depth; -1 for strings, comments and quoted identifiers. */
    static int[] profile(String sql) {
        int[] depths = new int[sql.length()];
        int current = 0;
        int i = 0;
        while (i < sql.length()) {
            char c = sql.charAt(i);

            // String: '...' with '' as an embedded quote
            if (c == '\'') {
                depths[i++] = -1;
                while (i < sql.length()) {
                    if (sql.charAt(i) == '\'') {
                        depths[i++] = -1;
                        if (i < sql.length() && sql.charAt(i) == '\'') {
                            depths[i++] = -1;   // doubled: still part of it
                            continue;
                        }
                        break;
                    }
                    depths[i++] = -1;
                }
                continue;
            }

            // Identifier in double quotes: "my table"
            if (c == '"') {
                depths[i++] = -1;
                while (i < sql.length()) {
                    boolean endPos = sql.charAt(i) == '"';
                    depths[i++] = -1;
                    if (endPos) break;
                }
                continue;
            }

            // Line comment
            if (c == '-' && i + 1 < sql.length() && sql.charAt(i + 1) == '-') {
                while (i < sql.length() && sql.charAt(i) != '\n') {
                    depths[i++] = -1;
                }
                continue;
            }

            // Block comment
            if (c == '/' && i + 1 < sql.length() && sql.charAt(i + 1) == '*') {
                depths[i++] = -1;
                depths[i++] = -1;
                while (i < sql.length()) {
                    if (sql.charAt(i) == '*' && i + 1 < sql.length() && sql.charAt(i + 1) == '/') {
                        depths[i++] = -1;
                        depths[i++] = -1;
                        break;
                    }
                    depths[i++] = -1;
                }
                continue;
            }

            if (c == '(') {
                depths[i++] = current++;
                continue;
            }
            if (c == ')') {
                current--;
                depths[i++] = current;
                continue;
            }
            depths[i++] = current;
        }
        return depths;
    }

    /** First match from {@code since} onwards that stands on the top level. */
    static Matcher atTopLevel(String sql, Pattern muster, int since, int[] depths) {
        Matcher m = muster.matcher(sql);
        int fromPos = since;
        while (m.find(fromPos)) {
            if (depths[m.start()] == 0) {
                return m;
            }
            fromPos = m.start() + 1;
            if (fromPos >= sql.length()) break;
        }
        return null;
    }

    /** Position of the closing parenthesis for the one at {@code open}, or -1. */
    static int matchingParen(String sql, int openIdx, int[] depths) {
        if (openIdx < 0 || openIdx >= sql.length()) return -1;
        int level = depths[openIdx];
        for (int i = openIdx + 1; i < sql.length(); i++) {
            if (sql.charAt(i) == ')' && depths[i] == level) {
                return i;
            }
        }
        return -1;
    }
}
