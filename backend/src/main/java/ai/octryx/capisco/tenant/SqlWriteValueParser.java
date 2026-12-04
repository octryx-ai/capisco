package ai.octryx.capisco.tenant;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static ai.octryx.capisco.tenant.SqlWriteText.atTopLevel;
import static ai.octryx.capisco.tenant.SqlWriteText.countPlaceholders;
import static ai.octryx.capisco.tenant.SqlWriteText.nextCommaAtLevel;

/** Reads the tenant value a write statement assigns, as far as it is known before execution. */
final class SqlWriteValueParser {

    /** A value that is written as a number. */
    private static final Pattern NUMBER = Pattern.compile("[+-]?\\d+(?:\\.\\d+)?");

    private SqlWriteValueParser() {
    }

    /**
     * The value that the SET assigns to the tenant column - {@code null} when
     * it does not touch it at all.
     */
    static Value valueInSet(String sql, int[] depth, String column, Object[] parameters) {
        Matcher set = atTopLevel(sql,
                Pattern.compile("\\bSET\\b", Pattern.CASE_INSENSITIVE), 0, depth);
        if (set == null) return null;
        Matcher where = atTopLevel(sql,
                Pattern.compile("\\bWHERE\\b", Pattern.CASE_INSENSITIVE), set.end(), depth);
        int endPos = where != null ? where.start() : sql.length();

        // The anchor at the front matters: without it the pattern would also
        // hit a column like "booking_tenant_no" and check the wrong value.
        Matcher assignment = Pattern.compile(
                "(?:\\bSET\\b|,)\\s*(?:[A-Za-z_][A-Za-z0-9_$]*\\s*\\.\\s*)?" + Pattern.quote(column)
                + "\\s*=", Pattern.CASE_INSENSITIVE).matcher(sql);
        // Search from the word SET itself, not behind it - the pattern anchors
        // itself on SET or on the comma in front of it.
        int of = set.start();
        while (of < sql.length() && assignment.find(of)) {
            if (assignment.end() > endPos) return null;
            if (depth[assignment.end() - 1] == 0) {
                int valueEnd = nextCommaAtLevel(sql, depth, assignment.end(), endPos);
                return valueFrom(sql, depth, assignment.end(), valueEnd, parameters);
            }
            of = assignment.end();
            if (of >= sql.length()) break;
        }
        return null;
    }

    /** A value that could be determined before execution. */
    record Value(String text, boolean explicitNull) {
        static Value of(String text) {
            return new Value(text, false);
        }

        static Value global() {
            return new Value(null, true);
        }
    }

    /**
     * The value of an expression, as far as it can be determined beforehand at all: a question mark
     * (then it stands in the parameters), a string, a number or an explicit {@code NULL}.
     */
    static Value valueFrom(String sql, int[] depth, int of, int until, Object[] parameters) {
        String raw = sql.substring(of, until).trim();
        // Strip casts: "?::int" is the same parameter as "?".
        String withoutCast = raw.replaceAll("(?i)::\\s*[a-z_][a-z0-9_]*(?:\\s*\\[\\s*\\])?", "").trim();
        if ("?".equals(withoutCast)) {
            int position = countPlaceholders(sql, depth, of + raw.indexOf('?'));
            if (parameters == null || position >= parameters.length) {
                return null;
            }
            Object value = parameters[position];
            // A parameter that is null writes NULL - the value is thereby very
            // well known, just empty.
            return value != null ? Value.of(String.valueOf(value)) : Value.global();
        }
        if ("NULL".equalsIgnoreCase(withoutCast)) {
            return Value.global();
        }
        if (withoutCast.length() >= 2 && withoutCast.startsWith("'") && withoutCast.endsWith("'")) {
            return Value.of(withoutCast.substring(1, withoutCast.length() - 1).replace("''", "'"));
        }
        if (NUMBER.matcher(withoutCast).matches()) {
            return Value.of(withoutCast);
        }
        return null;
    }

}
