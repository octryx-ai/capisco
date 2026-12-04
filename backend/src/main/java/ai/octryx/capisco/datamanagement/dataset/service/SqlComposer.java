package ai.octryx.capisco.datamanagement.dataset.service;

/**
 * Embeds a foreign query as a subquery or extends it by a clause, always on a new line so a
 * trailing line comment cannot swallow the addition.
 */
public final class SqlComposer {

    private SqlComposer() {
    }

    /**
     * Whitespace and trailing semicolons removed.
     *
     * <p>A semicolon ends the statement: inside a subquery it is a syntax
     * error, and in front of an appended clause it pushes that clause behind
     * the end of the statement.
     */
    public static String withoutTrailingSemicolon(String sql) {
        if (sql == null) {
            return "";
        }
        String body = sql.strip();
        int endPos = body.length();
        while (endPos > 0 && (body.charAt(endPos - 1) == ';' || Character.isWhitespace(body.charAt(endPos - 1)))) {
            endPos--;
        }
        return body.substring(0, endPos);
    }

    /**
     * Embed the query as a subquery - select list {@code *}.
     */
    public static String embed(String base, String alias) {
        return embed(base, alias, "*");
    }

    /** Embed the query as a subquery. */
    public static String embed(String base, String alias, String selection) {
        return "SELECT " + selection + " FROM (\n" + withoutTrailingSemicolon(base) + "\n) AS " + alias;
    }

    /** Append a clause - WHERE, ORDER BY, LIMIT/OFFSET. The line break goes BEFORE the clause. */
    public static String append(String base, String addition) {
        String body = withoutTrailingSemicolon(base);
        if (addition == null || addition.isBlank()) {
            return body;
        }
        return body + "\n" + addition.strip();
    }
}
