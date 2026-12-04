package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SqlLexer;
import ai.octryx.capisco.datamanagement.dataset.service.SqlLexer.Token;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Every table a SELECT reads, at every depth: FROM lists, joins, subqueries, CTE bodies and set-operation branches.
 * The tenant filter wraps each of them, so no table escapes the condition by being joined or nested.
 */
final class SqlTableRefs {

    /**
     * One table (or table function) in a FROM list. {@code replaceEnd} covers a FINAL right behind the name;
     * {@code laterFinal} is a FINAL behind the alias that moves into the wrapper.
     */
    record Ref(String name, int start, int replaceEnd, String alias, boolean fin, int[] laterFinal,
               int depth, boolean function, boolean cte) {
        /** The name as an alias: its last part, as written. */
        String bareName() {
            int dot = name.lastIndexOf('.');
            return dot < 0 ? name : name.substring(dot + 1);
        }
    }

    record Result(List<Ref> refs, boolean topLevelSetOperation) { }

    private static final Set<String> ENDS_FROM = Set.of("WHERE", "GROUP", "ORDER", "HAVING", "LIMIT", "OFFSET",
            "UNION", "EXCEPT", "INTERSECT", "MINUS", "WINDOW", "QUALIFY", "FETCH", "FOR", "SETTINGS", "FORMAT",
            "PREWHERE", "RETURNING", "INTO", "CONNECT", "START");
    private static final Set<String> SET_OPERATORS = Set.of("UNION", "EXCEPT", "INTERSECT", "MINUS");
    /** Words behind a table name that are no alias. */
    private static final Set<String> NO_ALIAS = Set.of("WHERE", "ON", "USING", "JOIN", "LEFT", "RIGHT", "INNER",
            "OUTER", "FULL", "CROSS", "NATURAL", "GROUP", "ORDER", "HAVING", "LIMIT", "OFFSET", "UNION", "EXCEPT",
            "INTERSECT", "MINUS", "FINAL", "SAMPLE", "ARRAY", "PREWHERE", "GLOBAL", "ANY", "ALL", "ASOF", "SEMI", "ANTI",
            "SETTINGS", "FORMAT", "WINDOW", "QUALIFY", "FETCH", "FOR", "TABLESAMPLE", "PASTE", "LATERAL",
            "RETURNING", "INTO", "WITH", "STRAIGHT_JOIN", "LOCAL", "PARTITION");

    /**
     * Functions that run a statement given as text or read a table by name, wherever they stand; the condition cannot
     * reach inside them, so they are reported like a table function.
     */
    private static final Set<String> READS_BY_NAME = Set.of("query_to_xml", "query_to_xmlschema",
            "query_to_xml_and_xmlschema", "table_to_xml", "table_to_xmlschema", "table_to_xml_and_xmlschema",
            "cursor_to_xml", "schema_to_xml", "schema_to_xmlschema", "schema_to_xml_and_xmlschema", "database_to_xml",
            "database_to_xmlschema", "database_to_xml_and_xmlschema", "ts_stat", "ts_rewrite", "dblink", "dblink_exec",
            "dblink_open", "dblink_fetch", "joinget", "joingetornull", "dicthas", "dictisin");

    /** Per bracket depth: inside a SELECT, inside its FROM list, a table expected next, inside an ARRAY JOIN list. */
    private static final class Scope {
        boolean select;
        boolean from;
        boolean expect;
        boolean arrayJoin;
        /** The word in front of the bracket that opened this depth, upper case; null for none. */
        String opener;
    }

    private record Cte(String name, int visibleFrom, int scopeEnd) { }

    private SqlTableRefs() {
    }

    static Result read(String sql, boolean backslash) {
        List<Token> t = SqlLexer.significant(sql, backslash);
        List<Cte> ctes = ctes(t, sql.length());
        Map<Integer, Scope> scopes = new HashMap<>();
        scopes.put(0, new Scope());
        List<Ref> refs = new ArrayList<>();
        boolean setOperation = false;
        for (int i = 0; i < t.size(); i++) {
            Token tok = t.get(i);
            int d = tok.depth();
            Scope s = scopes.computeIfAbsent(d, k -> new Scope());
            if (tok.isSymbol('(') || tok.isSymbol('[')) {
                Scope child = new Scope();
                child.opener = i > 0 && t.get(i - 1).kind() == SqlLexer.Kind.WORD ? t.get(i - 1).upper() : null;
                if (s.from && s.expect) {
                    // a derived table or a bracketed join: its first word decides
                    child.from = true;
                    child.expect = true;
                    s.expect = false;
                }
                scopes.put(d + 1, child);
                continue;
            }
            if (tok.isSymbol(')') || tok.isSymbol(']')) {
                scopes.remove(d + 1);
                continue;
            }
            if (tok.isSymbol(',')) {
                if (s.from && !s.arrayJoin) s.expect = true;
                continue;
            }
            String word = tok.kind() == SqlLexer.Kind.WORD ? tok.upper() : null;
            if (word != null && readsByName(t, i, word, backslash, s)) {
                refs.add(new Ref(tok.text(), tok.start(), tok.end(), null, false, null, d, true, false));
                s.expect = false;
                continue;
            }
            if (word != null && SET_OPERATORS.contains(word) && d == 0) setOperation = true;
            if ("WITH".equals(word) && s.expect) {
                // a bracket that starts a statement of its own
                s.from = false;
                s.expect = false;
                continue;
            }
            if ("SELECT".equals(word)) {
                s.select = true;
                s.from = false;
                s.expect = false;
                continue;
            }
            if ("FROM".equals(word) && s.select) {
                s.from = true;
                s.expect = true;
                s.arrayJoin = false;
                continue;
            }
            if ("TABLE".equals(word) && i + 1 < t.size() && nameToken(t.get(i + 1)) && !s.expect) {
                // PostgreSQL's "TABLE t" reads a whole table without FROM: reported like a table function
                refs.add(new Ref("TABLE", tok.start(), tok.end(), null, false, null, d, true, false));
                continue;
            }
            if (!s.from) continue;
            if ("JOIN".equals(word)) {
                s.arrayJoin = i > 0 && t.get(i - 1).isWord("ARRAY");
                s.expect = !s.arrayJoin;
                continue;
            }
            if (word != null && ENDS_FROM.contains(word)) {
                s.from = false;
                s.expect = false;
                continue;
            }
            if (!s.expect) continue;
            if ("LATERAL".equals(word) || "ONLY".equals(word)) continue;
            if ("VALUES".equals(word)) {
                s.expect = false;
                continue;
            }
            if (word == null && tok.kind() != SqlLexer.Kind.QUOTED_IDENT) {
                s.expect = false;
                continue;
            }
            i = reference(sql, t, i, ctes, refs);
            s.expect = false;
        }
        return new Result(refs, setOperation);
    }

    /** A call of a {@link #READS_BY_NAME} function, or ClickHouse's {@code IN table} outside POSITION(a IN b). */
    private static boolean readsByName(List<Token> t, int i, String word, boolean backslash, Scope s) {
        boolean call = i + 1 < t.size() && t.get(i + 1).isSymbol('(');
        String lower = word.toLowerCase(java.util.Locale.ROOT);
        if (call && (READS_BY_NAME.contains(lower) || lower.startsWith("dictget"))) return true;
        return backslash && "IN".equals(word) && i + 1 < t.size() && nameToken(t.get(i + 1))
                && (s.opener == null || !Set.of("POSITION", "LOCATE", "AGAINST").contains(s.opener));
    }

    /** Reads the table name starting at {@code i} with its alias; returns the index of its last name token. */
    private static int reference(String sql, List<Token> t, int i, List<Cte> ctes, List<Ref> refs) {
        int j = i;
        while (j + 2 < t.size() && t.get(j + 1).isSymbol('.') && nameToken(t.get(j + 2))) j += 2;
        Token first = t.get(i);
        String name = sql.substring(first.start(), t.get(j).end());
        if (j + 1 < t.size() && t.get(j + 1).isSymbol('(')) {
            refs.add(new Ref(name, first.start(), t.get(j).end(), null, false, null, first.depth(), true, false));
            return j;
        }
        int k = j + 1;
        int replaceEnd = t.get(j).end();
        boolean fin = false;
        if (k < t.size() && t.get(k).isWord("FINAL")) {
            fin = true;
            replaceEnd = t.get(k).end();
            k++;
        }
        String alias = null;
        int[] laterFinal = null;
        if (k < t.size() && t.get(k).isWord("AS")) k++;
        if (k < t.size() && (t.get(k).kind() == SqlLexer.Kind.QUOTED_IDENT
                || t.get(k).kind() == SqlLexer.Kind.WORD && !NO_ALIAS.contains(t.get(k).upper()))) {
            alias = t.get(k).text();
            if (!fin && k + 1 < t.size() && t.get(k + 1).isWord("FINAL")) {
                fin = true;
                laterFinal = new int[]{t.get(k + 1).start(), t.get(k + 1).end()};
            }
        }
        int at = first.start();
        boolean cte = name.indexOf('.') < 0 && ctes.stream()
                .anyMatch(c -> c.name().equals(name) && at >= c.visibleFrom() && at < c.scopeEnd());
        refs.add(new Ref(name, at, replaceEnd, alias, fin, laterFinal, first.depth(), false, cte));
        return j;
    }

    private static boolean nameToken(Token token) {
        return token.kind() == SqlLexer.Kind.WORD || token.kind() == SqlLexer.Kind.QUOTED_IDENT;
    }

    /** The names a WITH defines, each visible after its own body up to the end of the enclosing bracket. */
    private static List<Cte> ctes(List<Token> t, int length) {
        List<Cte> out = new ArrayList<>();
        for (int i = 0; i < t.size(); i++) {
            if (!t.get(i).isWord("WITH")) continue;
            int d = t.get(i).depth();
            int scopeEnd = length;
            for (int k = i + 1; k < t.size(); k++) {
                if (t.get(k).isSymbol(')') && t.get(k).depth() < d) {
                    scopeEnd = t.get(k).start();
                    break;
                }
            }
            int k = i + 1;
            if (k < t.size() && t.get(k).isWord("RECURSIVE")) k++;
            while (k < t.size() && nameToken(t.get(k))) {
                String name = t.get(k).text();
                int m = k + 1;
                if (m < t.size() && t.get(m).isSymbol('(')) m = close(t, m) + 1;
                if (m >= t.size() || !t.get(m).isWord("AS")) break;
                m++;
                if (m < t.size() && t.get(m).isWord("NOT")) m++;
                if (m < t.size() && t.get(m).isWord("MATERIALIZED")) m++;
                if (m >= t.size() || !t.get(m).isSymbol('(')) break;
                int end = close(t, m);
                if (end < 0) break;
                out.add(new Cte(name, t.get(end).end(), scopeEnd));
                if (end + 1 < t.size() && t.get(end + 1).isSymbol(',')) {
                    k = end + 2;
                } else {
                    break;
                }
            }
        }
        return out;
    }

    /** Index of the bracket closing the one at {@code open}, or -1. */
    private static int close(List<Token> t, int open) {
        int depth = t.get(open).depth();
        for (int k = open + 1; k < t.size(); k++) {
            if ((t.get(k).isSymbol(')') || t.get(k).isSymbol(']')) && t.get(k).depth() == depth) return k;
        }
        return -1;
    }
}
