package ai.octryx.capisco.appbuilder.query;

import ai.octryx.capisco.appbuilder.query.WrapperTokens.Token;

import java.util.List;
import java.util.Set;

/**
 * Validates the grid's filter / sort / paging hull around the registered statement marker {@code __BASE__}.
 * Conditions are checked token by token, so the hull can restrict, order and cut rows but never read anything else.
 */
public final class WrapperGrammar {

    public static final String BASE = "__BASE__";
    private static final Set<String> ALIASES = Set.of("__sp", "__sp_count", "__sp_capped", "base", "pivot_base", "__dv");
    /** The pivot's aggregates over one column of the statement (pivotModel.buildPivotSql). */
    private static final Set<String> AGGREGATES = Set.of("SUM", "AVG", "COUNT", "MIN", "MAX");
    private static final Set<String> FUNCTIONS = Set.of("CAST", "BTRIM", "TRIM", "LOWER", "UPPER", "NOW", "COUNT", "COALESCE");
    private static final Set<String> KEYWORDS = Set.of("AND", "OR", "NOT", "IN", "IS", "NULL", "LIKE", "ILIKE", "BETWEEN", "TRUE", "FALSE",
            "AS", "TEXT", "TIMESTAMP", "DATE", "VARCHAR", "INTEGER", "BIGINT", "DOUBLE", "NUMERIC", "INTERVAL", "CURRENT_DATE",
            "CURRENT_TIMESTAMP", "ASC", "DESC", "NULLS", "FIRST", "LAST", "ORDER", "BY", "LIMIT", "OFFSET", "WHERE");
    private static final Set<String> FORBIDDEN = Set.of("SELECT", "FROM", "JOIN", "UNION", "WITH", "INTO", "EXCEPT", "INTERSECT",
            "FORMAT", "SETTINGS", "ARRAY", "GLOBAL", "PREWHERE", "SAMPLE", "FINAL", "INSERT", "UPDATE", "DELETE", "DROP",
            "ALTER", "CREATE", "SYSTEM", "GRANT", "ATTACH", "DETACH", "OPTIMIZE", "RENAME", "TRUNCATE", "KILL", "EXISTS");

    private final List<Token> tokens;
    private int pos;

    private WrapperGrammar(List<Token> tokens) {
        this.tokens = tokens;
    }

    /** Throws IllegalArgumentException when the hull is not of the allowed form. */
    public static void validate(String hull) {
        if (hull == null || hull.length() > 20_000) {
            throw refused("missing or too long");
        }
        WrapperGrammar g = new WrapperGrammar(WrapperTokens.tokenize(hull));
        g.hull();
        if (g.pos != g.tokens.size()) {
            throw refused("unexpected '" + g.tokens.get(g.pos).text() + "'");
        }
        if (g.tokens.stream().filter(t -> t.text().equals(BASE)).count() != 1) {
            throw refused("the statement marker must occur exactly once");
        }
    }

    private void hull() {
        expectWord("SELECT");
        projection();
        expectWord("FROM");
        expect("(");
        if (peekIs(BASE)) {
            pos++;
        } else {
            hull();
        }
        expect(")");
        if (peekWord("AS")) {
            pos++;
        }
        Token alias = next();
        if (!ALIASES.contains(alias.text())) {
            throw refused("unknown alias '" + alias.text() + "'");
        }
        if (peekWord("WHERE")) {
            pos++;
            condition();
        }
        if (peekWord("GROUP")) {
            pos++;
            expectWord("BY");
            do {
                expectKind("name");
            } while (comma());
        }
        if (peekWord("ORDER")) {
            pos++;
            expectWord("BY");
            condition();
        }
        if (peekWord("LIMIT")) {
            pos++;
            expectKind("number");
            if (peekWord("OFFSET")) {
                pos++;
                expectKind("number");
            }
        }
    }

    private void projection() {
        if (peekIs("*") || peekIs("1")) {
            pos++;
            return;
        }
        if (pos < tokens.size() && (tokens.get(pos).kind().equals("name")
                || AGGREGATES.contains(tokens.get(pos).upper()) && pos + 2 < tokens.size() && !tokens.get(pos + 2).text().equals("*"))) {
            do {
                pivotItem();
            } while (comma());
            return;
        }
        expectWord("COUNT");
        expect("(");
        expect("*");
        expect(")");
        expectWord("AS");
        if (!next().text().equals("__total")) {
            throw refused("unknown projection");
        }
    }

    /**
     * A pivot column: a column of the statement, or one aggregate over one such column, named - or the row count of
     * a group, COUNT(*) AS name (the value list's counts; it reads no column at all).
     */
    private void pivotItem() {
        if (tokens.get(pos).kind().equals("name")) {
            pos++;
            return;
        }
        Token agg = next();
        if (!agg.kind().equals("word") || !AGGREGATES.contains(agg.upper())) {
            throw refused("unknown aggregate");
        }
        expect("(");
        if (agg.upper().equals("COUNT") && peekIs("*")) {
            pos++;
            expect(")");
            expectWord("AS");
            expectKind("name");
            return;
        }
        if (peekWord("DISTINCT")) {
            pos++;
        }
        expectKind("name");
        expect(")");
        expectWord("AS");
        expectKind("name");
    }

    private boolean comma() {
        if (peekIs(",")) {
            pos++;
            return true;
        }
        return false;
    }

    /** A condition or an order list: allowed tokens until the end, a clause keyword of the hull, or the closing ")". */
    private void condition() {
        int depth = 0;
        while (pos < tokens.size()) {
            Token t = tokens.get(pos);
            String u = t.upper();
            if (depth == 0 && (t.text().equals(")") || t.kind().equals("word") && (u.equals("GROUP") || u.equals("ORDER") || u.equals("LIMIT")))) {
                return;
            }
            switch (t.kind()) {
                case "word" -> {
                    if (FORBIDDEN.contains(u) || t.text().equals(BASE)) {
                        throw refused("'" + t.text() + "' is not allowed in a condition");
                    }
                    if (u.equals("IN")) {
                        pos++;
                        valueList();
                        continue;
                    }
                    // a keyword before "(" is an operator ("ILIKE ('%' || ?)"), any other word a function call
                    boolean call = pos + 1 < tokens.size() && tokens.get(pos + 1).text().equals("(");
                    if (call && !FUNCTIONS.contains(u) && !KEYWORDS.contains(u)) {
                        throw refused("function '" + t.text() + "' is not allowed");
                    }
                    if (!call && !KEYWORDS.contains(u) && !t.text().matches("[A-Za-z_][A-Za-z0-9_]*")) {
                        throw refused("'" + t.text() + "'");
                    }
                }
                case "(" -> depth++;
                case ")" -> depth--;
                default -> { /* quoted identifier, string, number, ?, operator, comma, dot, star */ }
            }
            pos++;
        }
    }

    /** After IN: "(" values ")" - no column, no table, no statement. */
    private void valueList() {
        expect("(");
        while (true) {
            Token t = next();
            if (!(t.kind().equals("string") || t.kind().equals("number") || t.text().equals("?") || t.upper().equals("NULL"))) {
                throw refused("IN takes a list of values");
            }
            Token sep = next();
            if (sep.text().equals(")")) {
                return;
            }
            if (!sep.text().equals(",")) {
                throw refused("IN takes a list of values");
            }
        }
    }

    private Token next() {
        if (pos >= tokens.size()) {
            throw refused("ends too early");
        }
        return tokens.get(pos++);
    }

    private boolean peekIs(String text) {
        return pos < tokens.size() && tokens.get(pos).text().equals(text);
    }

    private boolean peekWord(String word) {
        return pos < tokens.size() && tokens.get(pos).kind().equals("word") && tokens.get(pos).upper().equals(word);
    }

    private void expect(String text) {
        if (!next().text().equals(text)) {
            throw refused("expected '" + text + "'");
        }
    }

    private void expectWord(String word) {
        Token t = next();
        if (!t.kind().equals("word") || !t.upper().equals(word)) {
            throw refused("expected " + word);
        }
    }

    private void expectKind(String kind) {
        if (!next().kind().equals(kind)) {
            throw refused("expected a " + kind);
        }
    }

    static IllegalArgumentException refused(String why) {
        return new IllegalArgumentException("The table filter was refused: " + why + ".");
    }
}
