package ai.octryx.capisco.datamanagement.dataset.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Service to modify SQL queries by injecting Row-Level Security (RLS) WHERE clauses */
@Service
public class SQLQueryModifier {
    private static final Logger logger = LoggerFactory.getLogger(SQLQueryModifier.class);

    // Pattern to find WHERE clause in SQL (case-insensitive)
    private static final Pattern WHERE_PATTERN = Pattern.compile(
        "\\bWHERE\\b", Pattern.CASE_INSENSITIVE
    );

    // Clauses that end the WHERE; RETURNING is listed because UPDATE/DELETE run through here too.
    private static final Pattern TAIL_CLAUSES_PATTERN = Pattern.compile(
        "\\b(ORDER\\s+BY|GROUP\\s+BY|HAVING|LIMIT|OFFSET|RETURNING)\\b",
        Pattern.CASE_INSENSITIVE
    );

    /** Set operators - every branch is a query of its own with its own WHERE. */
    private static final Pattern SET_OPERATOR = Pattern.compile(
        "\\b(UNION|EXCEPT|INTERSECT)\\b", Pattern.CASE_INSENSITIVE
    );

    private static final Pattern FROM_PATTERN = Pattern.compile(
        "\\bFROM\\b", Pattern.CASE_INSENSITIVE
    );

    /** Parenthesis depth per position; -1 for strings, comments and quoted identifiers. */
    public static int[] depthProfile(String sql) {
        return SqlDepth.profile(sql);
    }

    /** Inject RLS clauses into a SQL query */
    public String injectRlsClauses(String originalQuery, List<String> rlsClauses) {
        if (originalQuery == null || originalQuery.trim().isEmpty()) {
            throw new IllegalArgumentException("Query cannot be null or empty");
        }

        if (rlsClauses == null || rlsClauses.isEmpty()) {
            logger.debug("No RLS clauses to inject, returning original query");
            return originalQuery;
        }

        // Filter out empty/null RLS clauses
        List<String> validRlsClauses = rlsClauses.stream()
            .filter(StringUtils::hasText)
            .map(String::trim)
            .toList();

        if (validRlsClauses.isEmpty()) {
            logger.debug("No valid RLS clauses to inject, returning original query");
            return originalQuery;
        }

        logger.debug("Injecting {} RLS clauses into query", validRlsClauses.size());

        String modifiedQuery = injectRlsClausesInternal(originalQuery.trim(), validRlsClauses);

        logger.debug("Original query: {}", originalQuery);
        logger.debug("Modified query: {}", modifiedQuery);

        return modifiedQuery;
    }

    /**
     * The TenantTarget of the tenant condition: the first table in the FROM, with its alias if it
     * has one. An unqualified condition is not enough.
     */
    public String tablePrefix(String query) {
        TenantTarget target = target(query);
        return target != null ? target.prefix() : "";
    }

    /** What the tenant condition of the top level targets. */
    public record TenantTarget(String table, String prefix) { }

    /**
     * Like {@link #tablePrefix(String)}, but also returns the table name, or {@code null} when the
     * top level reads no table.
     */
    public TenantTarget target(String query) {
        if (query == null) return null;

        String sql = query.trim();
        int[] depths = depthProfile(sql);

        // The FROM of the TOP-LEVEL query, not just any.
        Matcher from = SqlDepth.atTopLevel(sql, FROM_PATTERN, 0, depths);
        if (from == null) return null;

        Matcher m = Pattern.compile(
                "^FROM\\s+(\\(|[a-zA-Z_][a-zA-Z0-9_.\"]*)"
                + "(?:\\s+(?:AS\\s+)?([a-zA-Z_][a-zA-Z0-9_]*))?",
                Pattern.CASE_INSENSITIVE).matcher(sql.substring(from.start()));
        if (!m.find()) return null;

        String first = m.group(1);
        String alias = m.group(2);

        if ("(".equals(first)) {
            // Subquery: only its alias can be the TenantTarget. What is wanted is
            // the MATCHING closing parenthesis - the first one in the text may
            // belong to a more deeply nested parenthesis.
            int openIdx = sql.indexOf('(', from.start());
            int closeIdx = SqlDepth.matchingParen(sql, openIdx, depths);
            if (closeIdx < 0) return null;
            Matcher below = Pattern.compile(
                    "^\\)\\s*(?:AS\\s+)?([a-zA-Z_][a-zA-Z0-9_]*)",
                    Pattern.CASE_INSENSITIVE).matcher(sql.substring(closeIdx));
            if (!below.find()) return null;
            String name = below.group(1);
            return KEYWORDS.contains(name.toUpperCase())
                    ? new TenantTarget(null, "") : new TenantTarget(null, name + ".");
        }

        if (alias != null && !KEYWORDS.contains(alias.toUpperCase())) {
            return new TenantTarget(first, alias + ".");
        }
        return new TenantTarget(first, first + ".");
    }

    /** Words that can follow the table name and are not an alias. */
    // ClickHouse words that may follow the table directly ("FROM t FINAL WHERE", "FROM t ARRAY JOIN ...") are no
    // alias either - read as one, the condition became "FINAL.tenant_id" and failed for every non-administrator.
    private static final java.util.Set<String> KEYWORDS = java.util.Set.of(
            "WHERE", "ORDER", "GROUP", "HAVING", "LIMIT", "OFFSET", "LEFT", "RIGHT",
            "INNER", "OUTER", "FULL", "CROSS", "JOIN", "ON", "UNION", "EXCEPT", "INTERSECT",
            "FINAL", "SAMPLE", "ARRAY", "PREWHERE", "GLOBAL", "ANY", "ALL", "ASOF", "SEMI", "ANTI", "SETTINGS", "FORMAT");

    /**
     * Appends the condition to the TOP-LEVEL query - independently of how deeply things are nested
     * below it.
     */
    private String injectRlsClausesInternal(String query, List<String> rlsClauses) {
        // Every group restriction is a complete expression. Without its own
        // parentheses, an OR in one group can bypass another group's AND and
        // even make the result depend on set iteration order.
        String combinedRlsClause = rlsClauses.size() == 1 ? rlsClauses.getFirst()
                : String.join(" AND ", rlsClauses.stream().map(clause -> "("+clause+")").toList());

        // A trailing semicolon would push everything appended behind the end of
        // the statement.
        String body = query;
        String end = "";
        int last = body.length();
        while (last > 0 && (Character.isWhitespace(body.charAt(last - 1)) || body.charAt(last - 1) == ';')) {
            last--;
        }
        if (last < body.length()) {
            end = body.substring(last);
            body = body.substring(0, last);
        }

        int[] depths = depthProfile(body);
        checkSetOperator(body, depths);

        Matcher where = SqlDepth.atTopLevel(body, WHERE_PATTERN, 0, depths);
        int since = where != null ? where.start() + 5 : 0;
        Matcher tail = SqlDepth.atTopLevel(body, TAIL_CLAUSES_PATTERN, since, depths);

        if (where != null) {
            // The page's own condition gets its parentheses too. Appended bare, "WHERE a = 1 OR 1 =
            // 1 AND (tenant)" binds as "a = 1 OR (1 = 1 AND tenant)" - every row of every tenant
            // for anybody who may send SQL.
            int cut = tail != null ? tail.start() : body.length();
            return body.substring(0, since) + " (" + body.substring(since, cut) + "\n) AND (" + combinedRlsClause + ") "
                    + body.substring(cut) + end;
        }
        String insertion = " WHERE (" + combinedRlsClause + ") ";

        if (tail != null) {
            // In the middle of the text: the insertion point stands on the top
            // level, so demonstrably NOT in a comment (the depth profile gives -1 there).
            return body.substring(0, tail.start()) + insertion + body.substring(tail.start()) + end;
        }
        // At the end: here the line break MUST be present. If the query ends with a line comment,
        // that would otherwise swallow the whole tenant condition - into valid SQL that returns all
        // tenants.
        return SqlComposer.append(body, insertion) + end;
    }

    /**
     * Set operators on the top level are REJECTED, not filtered. {@code SELECT ... FROM a UNION ALL
     * SELECT ... FROM b} are two queries.
     */
    private void checkSetOperator(String query, int[] depths) {
        Matcher m = SqlDepth.atTopLevel(query, SET_OPERATOR, 0, depths);
        if (m != null) {
            throw new IllegalStateException("This query combines several result sets with "
                    + m.group().toUpperCase() + ". A tenant condition would only hit the last"
                    + " branch and let the others through unfiltered. Please enclose the query"
                    + " in a subquery"
                    + " (SELECT * FROM ( ... ) t) or restrict it per branch.");
        }
    }

    /** A basic check that an RLS clause is safe to inject. */
    public boolean isValidRlsClause(String rlsClause) {
        if (!StringUtils.hasText(rlsClause)) {
            return false;
        }

        String lowered = rlsClause.toLowerCase().trim();

        // Check for dangerous SQL keywords
        String[] dangerousKeywords = {
            "insert", "update", "delete", "drop", "alter", "truncate",
            "create", "exec", "execute", "merge", "call", "declare",
            "sp_", "xp_", "--", "/*", "*/", ";"
        };

        for (String keyword : dangerousKeywords) {
            if (lowered.contains(keyword)) {
                logger.warn("RLS clause contains dangerous keyword '{}': {}", keyword, rlsClause);
                return false;
            }
        }

        return true;
    }

    /** Validate all RLS clauses */
    public boolean areValidRlsClauses(List<String> rlsClauses) {
        if (rlsClauses == null || rlsClauses.isEmpty()) {
            return true;
        }

        return rlsClauses.stream()
            .filter(StringUtils::hasText)
            .allMatch(this::isValidRlsClause);
    }
}
