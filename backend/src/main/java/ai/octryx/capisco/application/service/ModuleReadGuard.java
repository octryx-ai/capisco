package ai.octryx.capisco.application.service;

import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Refuses a module statement that would write through a bound data source: it must begin with a read verb, carry no
 * writing keyword outside literals and no second statement. Not a parser; it errs on refusing.
 */
final class ModuleReadGuard {

    private ModuleReadGuard() {
    }

    /** {@code --} to end of line, and {@code /* ... *}{@code /} including nested. */
    private static final Pattern LINE_COMMENT = Pattern.compile("--[^\n]*");
    private static final Pattern BLOCK_COMMENT = Pattern.compile("(?s)/\\*.*?\\*/");

    /** Single-quoted literals (with '' escapes) and dollar-quoted bodies. */
    private static final Pattern LITERAL =
            Pattern.compile("(?s)'(?:[^']|'')*'|\\$([A-Za-z_][A-Za-z_0-9]*)?\\$.*?\\$\\1?\\$");

    /** Double-quoted identifiers - a column may legitimately be called "delete". */
    private static final Pattern QUOTED_IDENTIFIER = Pattern.compile("\"(?:[^\"]|\"\")*\"");

    private static final Pattern MAY_BEGIN =
            Pattern.compile("^\\s*(?:\\(|SELECT|WITH|TABLE|VALUES)\\b", Pattern.CASE_INSENSITIVE);

    /**
     * Verbs that change something. Deliberately short: the opening check
     * already refuses anything that does not start as a query, so this list
     * only has to catch what can hide <em>inside</em> one.
     */
    private static final List<String> WRITING = List.of(
            "INSERT", "UPDATE", "DELETE", "MERGE", "TRUNCATE",
            "CREATE", "DROP", "ALTER", "GRANT", "REVOKE", "COPY");

    private static final Pattern WRITING_WORD = Pattern.compile(
            "\\b(" + String.join("|", WRITING) + ")\\b", Pattern.CASE_INSENSITIVE);

    /**
     * @param sql the statement as the module wrote it
     * @param needKey the binding it would run against, so the message names the
     *        data source rather than only the mistake
     * @throws IllegalArgumentException if the statement could write
     */
    static void requireRead(String sql, String needKey) {
        if (sql == null || sql.isBlank()) {
            throw new IllegalArgumentException("A module asked '" + needKey
                    + "' for rows with an empty statement.");
        }
        String bare = blank(sql);

        if (!MAY_BEGIN.matcher(bare).find()) {
            throw new IllegalArgumentException(refusal(needKey, sql,
                    "it does not begin as a query. A module reads through this binding;"
                    + " it writes into its own tables through the host's data source."));
        }

        Matcher writing = WRITING_WORD.matcher(bare);
        if (writing.find()) {
            throw new IllegalArgumentException(refusal(needKey, sql,
                    "it contains " + writing.group(1).toUpperCase(Locale.ROOT)
                    + ", which changes data even inside a query - PostgreSQL runs"
                    + " INSERT ... RETURNING and data-modifying CTEs through the read path."));
        }

        // Trailing semicolons are fine; one with a statement after it is not.
        int semicolon = bare.indexOf(';');
        if (semicolon >= 0 && !bare.substring(semicolon + 1).isBlank()) {
            throw new IllegalArgumentException(refusal(needKey, sql,
                    "it holds more than one statement. Whatever follows the semicolon"
                    + " is not covered by the tenant condition either."));
        }
    }

    /**
     * Comments removed, literals and quoted identifiers blanked to spaces.
     *
     * <p>Blanked rather than deleted so that offsets stay put and the words on
     * either side do not run together into a new one.
     */
    private static String blank(String sql) {
        String out = BLOCK_COMMENT.matcher(sql).replaceAll(ModuleReadGuard::spaces);
        out = LINE_COMMENT.matcher(out).replaceAll(ModuleReadGuard::spaces);
        out = LITERAL.matcher(out).replaceAll(ModuleReadGuard::spaces);
        return QUOTED_IDENTIFIER.matcher(out).replaceAll(ModuleReadGuard::spaces);
    }

    /**
     * Same length, same line breaks, no words.
     *
     * <p>Newlines are kept because a line comment ends at one: turning it into
     * a space would join the following line onto the commented-out text and
     * hide a keyword in plain sight.
     */
    private static String spaces(java.util.regex.MatchResult match) {
        return match.group().replaceAll("[^\n]", " ");
    }

    private static String refusal(String needKey, String sql, String because) {
        return "This statement was refused for the data source bound to '" + needKey
                + "' because " + because + "\n\nStatement:\n" + sql.strip();
    }
}
