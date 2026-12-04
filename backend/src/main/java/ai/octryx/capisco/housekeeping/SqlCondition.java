package ai.octryx.capisco.housekeeping;

/**
 * Whether an authored condition can be pasted into {@code WHERE ... AND (condition)} safely: its parenthesis depth must never go negative and end at zero.
 * Parentheses in string literals and comments are ignored, so {@code 1=1) OR (1=1} is refused but {@code name = ':-)'} is not.
 */
final class SqlCondition {

    private SqlCondition() {
    }

    /**
     * @throws IllegalArgumentException if the condition could reach outside itself
     */
    static void mustBeSelfContained(String condition) {
        if (condition == null || condition.isBlank()) {
            return;
        }
        String bare = withoutLiteralsAndComments(condition);
        int depth = 0;
        for (int i = 0; i < bare.length(); i++) {
            char c = bare.charAt(i);
            if (c == '(') {
                depth++;
            } else if (c == ')') {
                depth--;
                if (depth < 0) {
                    throw new IllegalArgumentException(
                            "This condition closes a bracket it did not open, so it would"
                                    + " escape into the rest of the statement and could match"
                                    + " far more than it appears to. Brackets must balance.");
                }
            }
        }
        if (depth != 0) {
            throw new IllegalArgumentException(
                    "This condition leaves " + depth + " bracket(s) open, so what follows it"
                            + " would become part of it. Brackets must balance.");
        }
    }

    /**
     * The condition with string literals and comments blanked out.
     *
     * <p>Replaced by spaces rather than removed, so positions stay comparable
     * and two tokens either side of a literal cannot accidentally join up.
     */
    private static String withoutLiteralsAndComments(String sql) {
        StringBuilder out = new StringBuilder(sql.length());
        int i = 0;
        while (i < sql.length()) {
            char c = sql.charAt(i);
            if (c == '\'') {
                i = skipQuoted(sql, i, out);
            } else if (c == '"') {
                i = skipDoubleQuoted(sql, i, out);
            } else if (c == '-' && i + 1 < sql.length() && sql.charAt(i + 1) == '-') {
                while (i < sql.length() && sql.charAt(i) != '\n') {
                    out.append(' ');
                    i++;
                }
            } else if (c == '/' && i + 1 < sql.length() && sql.charAt(i + 1) == '*') {
                while (i < sql.length()
                        && !(sql.charAt(i) == '*' && i + 1 < sql.length()
                             && sql.charAt(i + 1) == '/')) {
                    out.append(' ');
                    i++;
                }
                // The closing */ itself.
                for (int k = 0; k < 2 && i < sql.length(); k++, i++) {
                    out.append(' ');
                }
            } else {
                out.append(c);
                i++;
            }
        }
        return out.toString();
    }

    /*
     * SQL escapes a quote by doubling it, so '' inside a literal continues the
     * literal rather than ending it. Getting that wrong would treat the rest of
     * the condition as a string and count no brackets at all - the check would
     * pass everything and look like it worked.
     */
    private static int skipQuoted(String sql, int start, StringBuilder out) {
        out.append(' ');
        int i = start + 1;
        while (i < sql.length()) {
            if (sql.charAt(i) == '\'') {
                if (i + 1 < sql.length() && sql.charAt(i + 1) == '\'') {
                    out.append("  ");
                    i += 2;
                    continue;
                }
                out.append(' ');
                return i + 1;
            }
            out.append(' ');
            i++;
        }
        // Unterminated. Nothing more is structure, and the database will refuse it.
        return i;
    }

    private static int skipDoubleQuoted(String sql, int start, StringBuilder out) {
        out.append(' ');
        int i = start + 1;
        while (i < sql.length()) {
            out.append(' ');
            if (sql.charAt(i) == '"') {
                return i + 1;
            }
            i++;
        }
        return i;
    }
}
