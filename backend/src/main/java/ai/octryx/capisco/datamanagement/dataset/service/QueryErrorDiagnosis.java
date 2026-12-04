package ai.octryx.capisco.datamanagement.dataset.service;

import java.sql.SQLException;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Interprets the error of a rejected query so the page author, often a business user, can act on it. */
public record QueryErrorDiagnosis(
        Kind kind,
        String sqlState,
        /** The identifier it hangs on - column, table, function. May be null. */
        String identifier,
        /** The database's sentence, untruncated. */
        String databaseMessage,
        /** English fallback text, in case the key is not translated. */
        String message,
        String i18nKey) {

    public enum Kind {
        UNKNOWN_COLUMN,
        AMBIGUOUS_COLUMN,
        UNKNOWN_TABLE,
        UNKNOWN_FUNCTION,
        TYPE_MISMATCH,
        SYNTAX,
        REJECTED
    }

    /** SQLSTATE class 42: the query is at fault, not the server. */
    private static final String SQLSTATE_CLASS_QUERY_ERROR = "42";

    private static final Pattern MISSING_COLUMN =
            Pattern.compile("column\\s+\"?([\\w.$]+)\"?\\s+does not exist", Pattern.CASE_INSENSITIVE);
    private static final Pattern AMBIGUOUS_COLUMN_PATTERN =
            Pattern.compile("column reference\\s+\"?([\\w.$]+)\"?\\s+is ambiguous", Pattern.CASE_INSENSITIVE);
    private static final Pattern MISSING_TABLE =
            Pattern.compile("relation\\s+\"?([\\w.$]+)\"?\\s+does not exist", Pattern.CASE_INSENSITIVE);
    private static final Pattern MISSING_FUNCTION =
            Pattern.compile("function\\s+([\\w.$]+)\\s*\\(", Pattern.CASE_INSENSITIVE);
    private static final Pattern SYNTAX_AT =
            Pattern.compile("syntax error at or near\\s+\"?([^\"\\n]+)\"?", Pattern.CASE_INSENSITIVE);

    /**
     * Looks for the first {@link SQLException} in the cause chain and interprets
     * it. Empty when there is no query error - then it stays a server error,
     * because then the server really is at fault (connection gone, timeout,
     * permissions).
     */
    public static Optional<QueryErrorDiagnosis> interpret(Throwable error) {
        // Bounded depth: cause chains can run in a circle (a has b as its cause,
        // b again a). Real chains are a few links long.
        Throwable t = error;
        for (int depths = 0; t != null && depths < 20; depths++, t = t.getCause()) {
            if (t instanceof SQLException sql && sql.getSQLState() != null) {
                Optional<QueryErrorDiagnosis> d = interpret(sql.getSQLState(), sql.getMessage());
                if (d.isPresent()) {
                    return d;
                }
            }
        }
        return Optional.empty();
    }

    /** For callers that only have SQLSTATE and text (e.g. collected messages). */
    public static Optional<QueryErrorDiagnosis> interpret(String sqlState, String databaseMessage) {
        if (sqlState == null || !sqlState.startsWith(SQLSTATE_CLASS_QUERY_ERROR)) {
            return Optional.empty();
        }
        String text = databaseMessage == null ? "" : databaseMessage;

        Matcher m;
        if ((m = AMBIGUOUS_COLUMN_PATTERN.matcher(text)).find()) {
            String column = m.group(1);
            return build(Kind.AMBIGUOUS_COLUMN, sqlState, column, text,
                    "The column \"" + column + "\" exists in more than one table of this query. "
                            + "Qualify it with its table alias, for example \"e." + column + "\".",
                    "dataset.query.error.ambiguous_column");
        }
        if ((m = MISSING_COLUMN.matcher(text)).find()) {
            String column = m.group(1);
            return build(Kind.UNKNOWN_COLUMN, sqlState, column, text,
                    "The query refers to a column that does not exist: \"" + column + "\". "
                            + "Check it against the columns the FROM clause actually provides.",
                    "dataset.query.error.unknown_column");
        }
        if ((m = MISSING_TABLE.matcher(text)).find()) {
            String table = m.group(1);
            return build(Kind.UNKNOWN_TABLE, sqlState, table, text,
                    "The query refers to a table or view that does not exist: \"" + table + "\".",
                    "dataset.query.error.unknown_table");
        }
        if (text.toLowerCase().contains("does not exist") && (m = MISSING_FUNCTION.matcher(text)).find()) {
            String functionName = m.group(1);
            return build(Kind.UNKNOWN_FUNCTION, sqlState, functionName, text,
                    "The query calls a function that does not exist: \"" + functionName + "\".",
                    "dataset.query.error.unknown_function");
        }
        if ((m = SYNTAX_AT.matcher(text)).find()) {
            String position = m.group(1).trim();
            return build(Kind.SYNTAX, sqlState, position, text,
                    "The query is not valid SQL. The database stopped at \"" + position + "\".",
                    "dataset.query.error.syntax");
        }
        if ("42804".equals(sqlState) || "42883".equals(sqlState)) {
            return build(Kind.TYPE_MISMATCH, sqlState, null, text,
                    "The query compares or combines values of types that do not fit together.",
                    "dataset.query.error.type_mismatch");
        }
        return build(Kind.REJECTED, sqlState, null, text,
                "The database rejected this query.",
                "dataset.query.error.rejected");
    }

    private static Optional<QueryErrorDiagnosis> build(Kind kind, String sqlState, String identifier,
                                                   String databaseMessage, String message,
                                                   String key) {
        return Optional.of(new QueryErrorDiagnosis(kind, sqlState, identifier, databaseMessage, message, key));
    }
}
