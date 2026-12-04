package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService.StatementKind;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The read-only barrier and LIMIT handling for dataset queries; pure text checks without state. */
final class QueryStatements {

    /** {@code SELECT ...} or a CTE; whether the CTE only reads is decided by {@link #FORBIDDEN}. */
    private static final Pattern READ_PATTERN =
            Pattern.compile("^\\s*(SELECT|WITH)\\s", Pattern.CASE_INSENSITIVE);

    /**
     * Everything in front of the statement an {@code EXPLAIN} refers to (Postgres options and words,
     * ClickHouse kinds and on/off settings). Only known words are listed, so nothing but a read can follow.
     */
    static final Pattern EXPLAIN_HEAD = Pattern.compile(
            "^\\s*EXPLAIN\\s*(?:\\((?<options>[^()]*)\\))?"
            + "(?<words>(?:\\s+(?:ANALYZE|ANALYSE|VERBOSE))*)"
            + "(?:\\s+(?:PLAN|ESTIMATE|PIPELINE|SYNTAX|AST))?"
            + "(?:\\s+(?:indexes|actions|header|description|json|projections|sorting|graph|compact)\\s*=\\s*[01]"
            + "(?:\\s*,\\s*(?:indexes|actions|header|description|json|projections|sorting|graph|compact)\\s*=\\s*[01])*)?"
            + "\\s+(?=SELECT\\s|WITH\\s)",
            Pattern.CASE_INSENSITIVE);

    /** A "LIMIT n [OFFSET m]" that is already present at the end of the query. */
    private static final Pattern TRAILING_LIMIT = Pattern.compile(
        "\\bLIMIT\\s+\\d+\\s*(OFFSET\\s+\\d+\\s*)?;?$",
        Pattern.CASE_INSENSITIVE
    );

    private QueryStatements() {
    }

    /** Refuses everything but a read or an EXPLAIN of one; checked for both literal dialects (fail closed). */
    static StatementKind validate(String query) {
        StatementKind standard = validate(query, false);
        validate(query, true);
        return standard;
    }

    /**
     * Refuses everything but one read or an EXPLAIN of one, read with the tokenizer of the dialect: several
     * statements, SELECT INTO and data-modifying CTEs are refused.
     */
    static StatementKind validate(String query, boolean backslash) {
        if (query == null || query.trim().isEmpty()) {
            throw new IllegalArgumentException("Query cannot be empty");
        }
        List<SqlLexer.Token> tokens = SqlLexer.tokens(query, backslash);
        List<SqlLexer.Token> words = tokens.stream().filter(SqlLexer.Token::significant).toList();
        if (words.isEmpty()) {
            throw new IllegalArgumentException("Query cannot be empty");
        }
        for (int i = 0; i < words.size(); i++) {
            if (words.get(i).isSymbol(';') && words.subList(i, words.size()).stream().anyMatch(t -> !t.isSymbol(';'))) {
                throw new IllegalArgumentException("Multiple SQL statements are not allowed");
            }
            if (words.get(i).kind() == SqlLexer.Kind.WORD && FORBIDDEN.contains(words.get(i).upper())) {
                throw new IllegalArgumentException("Query contains forbidden SQL keywords");
            }
        }
        String checkable = SqlLexer.render(tokens).trim();
        return READ_PATTERN.matcher(checkable).find() ? StatementKind.READ : explainKind(checkable);
    }

    /** Words that only a writing statement (or SELECT INTO) carries; a column of that name must be quoted. */
    private static final java.util.Set<String> FORBIDDEN = java.util.Set.of(
            "INSERT", "UPDATE", "DELETE", "DROP", "CREATE", "ALTER", "TRUNCATE", "EXEC", "EXECUTE", "MERGE", "CALL",
            "INTO", "GRANT", "REVOKE", "COPY", "UPSERT");

    /** An {@code EXPLAIN} of a read may run, ANALYZE included; anything else is refused. */
    private static StatementKind explainKind(String checkable) {
        Matcher head = EXPLAIN_HEAD.matcher(checkable);
        if (!head.find()) {
            throw new IllegalArgumentException(
                    "Only SELECT, WITH ... SELECT and EXPLAIN of those are allowed");
        }
        return StatementKind.EXPLAIN;
    }

    /** Checks the supplied values against the placeholders in the query. */
    static Object[] checkParameters(String query, List<Object> params) {
        List<Object> values = params == null ? List.of() : params;
        // Without values do not count: in Postgres a question mark is also a jsonb operator.
        if (values.isEmpty()) {
            return new Object[0];
        }
        long placeholder = stripCommentsAndLiterals(query).chars().filter(c -> c == '?').count();
        if (placeholder != values.size()) {
            throw new IllegalArgumentException("The query has " + placeholder
                    + " placeholders, but the number of values sent was " + values.size() + ".");
        }
        for (Object value : values) {
            if (value != null
                    && !(value instanceof String)
                    && !(value instanceof Number)
                    && !(value instanceof Boolean)) {
                throw new IllegalArgumentException("Unzulaessiger Parametertyp: "
                        + value.getClass().getSimpleName());
            }
        }
        return values.toArray();
    }

    /** Removes comments and strings; only for the check, the original is what runs. */
    static String stripCommentsAndLiterals(String query) {
        try {
            return SqlLexer.render(SqlLexer.tokens(query, false));
        } catch (SqlLexer.UnreadableSqlException unreadable) {
            return legacyStrip(query);
        }
    }

    private static String legacyStrip(String query) {
        return query
                .replaceAll("(?s)/\\*.*?\\*/", " ")
                .replaceAll("--[^\n]*", " ")
                .replaceAll("'(?:[^']|'')*'", "''");
    }

    /** Appends LIMIT/OFFSET unless the query is an EXPLAIN, already ends in a LIMIT or {@code limit} is -1. */
    static String addLimit(String query, int limit, int offset) {
        // A LIMIT on an EXPLAIN would explain a different plan from the one the page runs.
        if (EXPLAIN_HEAD.matcher(stripCommentsAndLiterals(query)).find()) {
            return query;
        }
        // Only a real trailing "LIMIT n" counts; column names like RATE_LIMIT must not defeat the limit.
        if (TRAILING_LIMIT.matcher(query.trim()).find()) {
            return query;
        }
        if (limit == -1) {
            return query;
        }
        // SqlComposer puts the LIMIT on its own line, so a trailing line comment cannot swallow it.
        String extra = offset > 0
                ? "LIMIT " + limit + " OFFSET " + offset
                : "LIMIT " + limit;
        return SqlComposer.append(query, extra);
    }
}
