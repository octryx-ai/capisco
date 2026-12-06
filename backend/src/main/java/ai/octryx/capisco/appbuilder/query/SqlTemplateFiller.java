package ai.octryx.capisco.appbuilder.query;

import ai.octryx.capisco.datamanagement.dataset.service.SqlLexer;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Fills the placeholders of a statement with values that can never become SQL. The template is read with the
 * dialect's tokenizer first, so a placeholder inside a string literal gets escaped text and one inside a quoted name
 * is refused.
 */
public final class SqlTemplateFiller {

    /** {@code {{...}}} first (the browser resolves them first), then {@code ${...}}. */
    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{([^}]+)}}|\\$\\{([^}]+)}|\\$(tabParam)\\b");
    private static final Pattern NUMBER = Pattern.compile("-?\\d{1,30}(\\.\\d{1,30})?");
    static final int MAX_VALUE = 10_000;

    public enum Dialect {
        /** Backslash is an escape character inside string literals. */
        BACKSLASH,
        /** Standard SQL: only the quote is doubled. */
        STANDARD;

        public static Dialect ofDriver(String driverClass) {
            return of(driverClass, null);
        }

        /** From the driver class and, for sources stored without one, the JDBC URL. */
        public static Dialect of(String driverClass, String url) {
            return SqlLexer.backslashDialect(driverClass, url) ? BACKSLASH : STANDARD;
        }
    }

    /**
     * A placeholder's value and whether the caller named it at all (a named null is SQL NULL); {@code text} keeps a
     * bare value a string literal even when it reads like a number.
     */
    public record Value(Object value, boolean present, boolean text) {
        public Value(Object value, boolean present) {
            this(value, present, false);
        }
    }

    /** Declared type of a page parameter ({@code paramTypes} of the page layout). */
    public enum ParamType { TEXT, NUMBER }

    /** Where a placeholder stands in the template. */
    enum Place { CODE, WHOLE_LITERAL, IN_LITERAL, IN_DOLLAR, IN_COMMENT, IN_NAME }

    private SqlTemplateFiller() {
    }

    /**
     * @param values      what the browser named: placeholder name (or "{{expression}}") -> value; a missing key is an
     *                    empty value, an explicit null is SQL NULL where the placeholder stands bare
     * @param serverValue the value the server decides for a name, or null when the name is the browser's
     */
    public static String fill(String template, Map<String, Object> values, Dialect dialect,
                              Function<String, String> serverValue) {
        return fill(template, values, dialect, serverValue, Map.of());
    }

    /**
     * As above, with declared page parameter types: a TEXT parameter is always a string literal, a NUMBER parameter
     * must be a number. Undeclared parameters keep the old rule (digits alone become a number).
     */
    public static String fill(String template, Map<String, Object> values, Dialect dialect,
                              Function<String, String> serverValue, Map<String, ParamType> paramTypes) {
        return fill(template, PLACEHOLDER, m -> {
            String name = m.group(1) != null ? "{{" + m.group(1).trim() + "}}" : m.group(2) != null ? m.group(2).trim() : "tabParam";
            String fromServer = m.group(2) != null ? serverValue.apply(name) : null;
            if (fromServer != null) return new Value(fromServer, true);
            Object value = values == null ? null : values.get(name);
            if (value != null && !(value instanceof String || value instanceof Number || value instanceof Boolean)) {
                throw new IllegalArgumentException("A placeholder value must be text, a number or a boolean.");
            }
            boolean present = values != null && values.containsKey(name);
            ParamType type = name.startsWith("param.") ? paramTypes.get(name.substring(6)) : null;
            if (type == ParamType.NUMBER && value != null && !String.valueOf(value).isBlank()
                    && !NUMBER.matcher(String.valueOf(value).trim()).matches()) {
                throw new IllegalArgumentException("The page parameter " + name.substring(6) + " must be a number.");
            }
            return new Value(value, present, type == ParamType.TEXT);
        }, dialect, SqlTemplateFiller::pageLiteral);
    }

    /**
     * The general form: every match of {@code placeholder} is replaced by its value, written for the place it stands
     * in. {@code bare} writes a value that stands as an expression of its own.
     */
    public static String fill(String template, Pattern placeholder, Function<MatchResult, Value> resolve, Dialect dialect,
                              java.util.function.BiFunction<Value, Dialect, String> bare) {
        List<MatchResult> found = new ArrayList<>();
        Matcher m = placeholder.matcher(template);
        while (m.find()) found.add(m.toMatchResult());
        if (found.isEmpty()) return template;
        List<SqlLexer.Token> tokens = SqlLexer.tokens(masked(template, found), dialect == Dialect.BACKSLASH);
        StringBuilder out = new StringBuilder();
        int last = 0;
        for (MatchResult match : found) {
            SqlLexer.Token token = covering(tokens, match.start());
            Place place = place(token, match);
            Value value = resolve.apply(match);
            switch (place) {
                case IN_NAME -> throw new IllegalArgumentException(
                        "A placeholder inside a quoted name cannot be filled safely; use a value list or an identifier.");
                case IN_COMMENT -> out.append(template, last, match.start());
                case WHOLE_LITERAL -> {
                    String hex = hexLiteral(value.value(), dialect);
                    if (hex != null) {
                        out.append(template, last, token.start()).append(hex);
                        last = token.end();
                        continue;
                    }
                    out.append(template, last, match.start()).append(inside(value, token.escaping()));
                }
                case IN_LITERAL -> out.append(template, last, match.start()).append(inside(value, token.escaping()));
                case IN_DOLLAR -> {
                    String text = inside(value, SqlLexer.Escaping.DOLLAR);
                    if (text.indexOf('$') >= 0) {
                        throw new IllegalArgumentException("A value inside a dollar-quoted text may not contain $.");
                    }
                    out.append(template, last, match.start()).append(text);
                }
                case CODE -> out.append(template, last, match.start()).append(bare.apply(value, dialect));
            }
            last = match.end();
        }
        return out.append(template, last, template.length()).toString();
    }

    /** The template with every placeholder replaced by letters of the same length, so only the SQL around it is read. */
    private static String masked(String template, List<MatchResult> found) {
        StringBuilder masked = new StringBuilder(template);
        for (MatchResult r : found) {
            for (int i = r.start(); i < r.end(); i++) masked.setCharAt(i, 'x');
        }
        return masked.toString();
    }

    private static SqlLexer.Token covering(List<SqlLexer.Token> tokens, int at) {
        for (SqlLexer.Token t : tokens) {
            if (t.start() <= at && at < t.end()) return t;
        }
        throw new IllegalStateException("No token at " + at);
    }

    private static Place place(SqlLexer.Token token, MatchResult match) {
        return switch (token.kind()) {
            case COMMENT -> Place.IN_COMMENT;
            case QUOTED_IDENT -> Place.IN_NAME;
            case STRING -> token.escaping() == SqlLexer.Escaping.DOLLAR ? Place.IN_DOLLAR
                    : token.start() == match.start() - 1 && token.end() == match.end() + 1 ? Place.WHOLE_LITERAL
                    : Place.IN_LITERAL;
            default -> Place.CODE;
        };
    }

    /** The value as the inside of a literal with the given escaping; null is the empty text. */
    static String inside(Value value, SqlLexer.Escaping escaping) {
        if (value.value() == null) return "";
        String text = checked(String.valueOf(value.value()));
        return escaping == SqlLexer.Escaping.BACKSLASH ? text.replace("\\", "\\\\").replace("'", "''")
                : escaping == SqlLexer.Escaping.DOLLAR ? text : text.replace("'", "''");
    }

    /** A bare page value: a number stays a number, a named null is NULL, anything else a literal. */
    static String pageLiteral(Value value, Dialect dialect) {
        if (value.value() == null) {
            return value.present() ? "NULL" : "";
        }
        String text = checked(String.valueOf(value.value()));
        if (!value.text() && NUMBER.matcher(text.trim()).matches()) return text.trim();
        String hex = hexLiteral(text, dialect);
        return hex != null ? hex : "'" + escape(text, dialect) + "'";
    }

    private static String checked(String text) {
        if (text.length() > MAX_VALUE) {
            throw new IllegalArgumentException("A placeholder value is longer than " + MAX_VALUE + " characters.");
        }
        return text.replace("\u0000", "");
    }

    /**
     * ClickHouse/MySQL: text with a quote or backslash goes in as unhex('...'). Hex digits read the same for the
     * database and the tenant/user filter.
     */
    public static String hexLiteral(Object value, Dialect dialect) {
        if (dialect != Dialect.BACKSLASH || !(value instanceof String text) || text.indexOf('\'') < 0 && text.indexOf('\\') < 0) {
            return null;
        }
        return "unhex('" + java.util.HexFormat.of().withUpperCase().formatHex(
                checked(text).getBytes(java.nio.charset.StandardCharsets.UTF_8)) + "')";
    }

    /**
     * The text as the inside of a plain string literal of the dialect; the quote is always doubled, so both dialects
     * see the same bounds. NUL never reaches a statement.
     */
    public static String escape(String text, Dialect dialect) {
        String clean = text.replace("\u0000", "");
        return dialect == Dialect.BACKSLASH
                ? clean.replace("\\", "\\\\").replace("'", "''")
                : clean.replace("'", "''");
    }
}
