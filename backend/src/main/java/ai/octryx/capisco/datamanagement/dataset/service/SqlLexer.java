package ai.octryx.capisco.datamanagement.dataset.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Splits SQL text into tokens the way the database reads it: strings, quoted identifiers, dollar quotes and
 * comments. Constructs two dialects would read differently are refused, so a check never sees other bounds than the
 * database.
 */
public final class SqlLexer {

    public enum Kind { WORD, QUOTED_IDENT, STRING, NUMBER, SYMBOL, COMMENT, SPACE }

    /** How the inside of a string token escapes: quote doubling only, backslash as well, or not at all ($$). */
    public enum Escaping { PLAIN, BACKSLASH, DOLLAR }

    /** One token; {@code depth} is the bracket depth at its start (a closing bracket carries the outer depth). */
    public record Token(Kind kind, int start, int end, String text, Escaping escaping, int depth) {
        public boolean isWord(String word) {
            return kind == Kind.WORD && text.equalsIgnoreCase(word);
        }

        public boolean isSymbol(char c) {
            return kind == Kind.SYMBOL && text.length() == 1 && text.charAt(0) == c;
        }

        public boolean significant() {
            return kind != Kind.SPACE && kind != Kind.COMMENT;
        }

        public String upper() {
            return text.toUpperCase(Locale.ROOT);
        }
    }

    /** Text the lexer cannot read with certainty; every caller treats it as a refusal. */
    public static final class UnreadableSqlException extends IllegalArgumentException {
        public UnreadableSqlException(String message) {
            super(message);
        }
    }

    private SqlLexer() {
    }

    /** ClickHouse and MySQL escape with a backslash inside literals; PostgreSQL and Trino do not. */
    public static boolean backslashDialect(String driverClass, String url) {
        String d = ((driverClass == null ? "" : driverClass) + " " + (url == null ? "" : url)).toLowerCase(Locale.ROOT);
        return d.contains("clickhouse") || d.contains("mysql") || d.contains("mariadb");
    }

    public static List<Token> tokens(String sql, boolean backslash) {
        List<Token> out = new ArrayList<>();
        int depth = 0;
        int i = 0;
        int n = sql.length();
        while (i < n) {
            char c = sql.charAt(i);
            char next = i + 1 < n ? sql.charAt(i + 1) : '\0';
            int start = i;
            if (Character.isWhitespace(c)) {
                while (i < n && Character.isWhitespace(sql.charAt(i))) i++;
                out.add(new Token(Kind.SPACE, start, i, sql.substring(start, i), null, depth));
            } else if (c == '-' && next == '-') {
                while (i < n && sql.charAt(i) != '\n' && sql.charAt(i) != '\r') i++;
                out.add(new Token(Kind.COMMENT, start, i, sql.substring(start, i), null, depth));
            } else if (c == '/' && next == '*') {
                i = blockComment(sql, i, backslash);
                out.add(new Token(Kind.COMMENT, start, i, sql.substring(start, i), null, depth));
            } else if (c == '#' && backslash) {
                throw new UnreadableSqlException("'#' outside a string is read as a comment by some databases.");
            } else if (c == '\'') {
                i = quoted(sql, i, '\'', backslash);
                out.add(new Token(Kind.STRING, start, i, sql.substring(start, i),
                        backslash ? Escaping.BACKSLASH : Escaping.PLAIN, depth));
            } else if (c == '"' || c == '`' && backslash) {
                i = quoted(sql, i, c, backslash);
                out.add(new Token(Kind.QUOTED_IDENT, start, i, sql.substring(start, i), null, depth));
            } else if (c == '$' && dollarTag(sql, i) != null) {
                if (backslash) {
                    throw new UnreadableSqlException("Dollar-quoted text is not read the same by every database.");
                }
                String tag = dollarTag(sql, i);
                int close = sql.indexOf(tag, i + tag.length());
                if (close < 0) throw new UnreadableSqlException("A dollar-quoted text is not closed.");
                i = close + tag.length();
                out.add(new Token(Kind.STRING, start, i, sql.substring(start, i), Escaping.DOLLAR, depth));
            } else if (wordStart(c)) {
                while (i < n && wordPart(sql.charAt(i))) i++;
                String word = sql.substring(start, i);
                if (!backslash && i < n && sql.charAt(i) == '\'' && word.equalsIgnoreCase("E")) {
                    // PostgreSQL E'...': backslash escapes inside
                    i = quoted(sql, i, '\'', true);
                    out.add(new Token(Kind.STRING, start, i, sql.substring(start, i), Escaping.BACKSLASH, depth));
                } else {
                    out.add(new Token(Kind.WORD, start, i, word, null, depth));
                }
            } else if (Character.isDigit(c) || c == '.' && Character.isDigit(next)) {
                i++;
                while (i < n && (Character.isLetterOrDigit(sql.charAt(i)) || sql.charAt(i) == '.' || sql.charAt(i) == '_'
                        || (sql.charAt(i) == '+' || sql.charAt(i) == '-') && (sql.charAt(i - 1) == 'e' || sql.charAt(i - 1) == 'E'))) {
                    i++;
                }
                out.add(new Token(Kind.NUMBER, start, i, sql.substring(start, i), null, depth));
            } else {
                if (c == ')' || c == ']') {
                    depth--;
                    if (depth < 0) throw new UnreadableSqlException("A closing bracket has no opening one.");
                }
                out.add(new Token(Kind.SYMBOL, start, i + 1, String.valueOf(c), null, depth));
                if (c == '(' || c == '[') depth++;
                i++;
            }
        }
        return out;
    }

    /** The significant tokens only (no spaces, no comments). */
    public static List<Token> significant(String sql, boolean backslash) {
        return tokens(sql, backslash).stream().filter(Token::significant).toList();
    }

    /** The text with strings as {@code ''}, comments as a blank and quoted identifiers as {@code "q"}. */
    public static String render(List<Token> tokens) {
        StringBuilder out = new StringBuilder();
        for (Token t : tokens) {
            switch (t.kind()) {
                case STRING -> out.append("''");
                case COMMENT -> out.append(' ');
                case QUOTED_IDENT -> out.append("\"q\"");
                default -> out.append(t.text());
            }
        }
        return out.toString();
    }

    private static int blockComment(String sql, int at, boolean backslash) {
        if (backslash && at + 2 < sql.length() && (sql.charAt(at + 2) == '!' || sql.charAt(at + 2) == '+')) {
            throw new UnreadableSqlException("Executable comments (/*! ... */) are not allowed.");
        }
        int end = sql.indexOf("*/", at + 2);
        if (end < 0) throw new UnreadableSqlException("A block comment is not closed.");
        // nesting is read differently by PostgreSQL and MySQL
        if (sql.substring(at + 2, end).contains("/*")) {
            throw new UnreadableSqlException("Nested block comments are not allowed.");
        }
        return end + 2;
    }

    /** End (exclusive) of a quoted run starting at {@code at}; the quote doubles, a backslash escapes when asked. */
    private static int quoted(String sql, int at, char quote, boolean backslash) {
        int i = at + 1;
        while (i < sql.length()) {
            char c = sql.charAt(i);
            if (backslash && c == '\\') {
                i += 2;
                continue;
            }
            if (c == quote) {
                if (i + 1 < sql.length() && sql.charAt(i + 1) == quote) {
                    i += 2;
                    continue;
                }
                return i + 1;
            }
            i++;
        }
        throw new UnreadableSqlException("A quoted text or name is not closed.");
    }

    /** {@code $tag$} at {@code at} when it opens a dollar quote, else null. */
    static String dollarTag(String sql, int at) {
        if (at > 0 && wordPart(sql.charAt(at - 1))) return null;
        int i = at + 1;
        while (i < sql.length() && wordPart(sql.charAt(i)) && sql.charAt(i) != '$') i++;
        if (i >= sql.length() || sql.charAt(i) != '$') return null;
        String tag = sql.substring(at, i + 1);
        return tag.length() > 2 && Character.isDigit(tag.charAt(1)) ? null : tag;
    }

    static boolean wordStart(char c) {
        return Character.isLetter(c) || c == '_';
    }

    static boolean wordPart(char c) {
        return Character.isLetterOrDigit(c) || c == '_' || c == '$';
    }
}
