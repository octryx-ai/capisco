package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.datamanagement.dataset.semantics.MetricTokenizer.Token;

import java.math.BigDecimal;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Function;

/**
 * The definition of a saved dataset metric, a small grammar instead of SQL so every chart gets the
 * same number. {@link #parse} reads the syntax, {@link #resolve} expands metric names and {@link
 * #check} holds the result against the dataset's fields.
 */
public final class MetricExpression {
    public static final int MAX_LENGTH = 2000;
    public static final int MAX_DEPTH = 5;

    public sealed interface Node {
    }

    public record Num(BigDecimal value) implements Node {
    }

    public record Neg(Node inner) implements Node {
    }

    /** op is one of + - * / */
    public record Bin(char op, Node left, Node right) implements Node {
    }

    /** @param field null = the rows themselves (count(*)) @param where null = every row */
    public record Agg(Aggregation aggregation, String field, Condition where) implements Node {
    }

    public record Ref(String metric) implements Node {
    }

    private final List<Token> tokens;
    private int pos;
    private int nesting;

    private MetricExpression(List<Token> tokens) {
        this.tokens = tokens;
    }

    // ------------------------------------------------------------------ parse

    public static Node parse(String text) {
        if (text == null || text.isBlank()) {
            throw new IllegalArgumentException("The metric has no expression.");
        }
        if (text.length() > MAX_LENGTH) {
            throw new IllegalArgumentException("The metric expression is longer than " + MAX_LENGTH + " characters.");
        }
        MetricExpression p = new MetricExpression(MetricTokenizer.tokenize(text));
        Node n = p.expr();
        if (p.peek().kind() != 'e') {
            throw refused("unexpected '" + p.peek().text() + "'");
        }
        return n;
    }

    private Node expr() {
        Node left = term();
        while (peek().kind() == 'o' && (peek().text().equals("+") || peek().text().equals("-"))) {
            char op = next().text().charAt(0);
            left = new Bin(op, left, term());
        }
        return left;
    }

    private Node term() {
        Node left = factor();
        while (peek().kind() == 'o' && (peek().text().equals("*") || peek().text().equals("/"))) {
            char op = next().text().charAt(0);
            left = new Bin(op, left, factor());
        }
        return left;
    }

    private Node factor() {
        if (++nesting > 50) {
            throw refused("nested too deeply");
        }
        try {
            Token t = next();
            if (t.kind() == 'n') {
                return new Num(new BigDecimal(t.text()));
            }
            if (t.kind() == 'o' && t.text().equals("-")) {
                return new Neg(factor());
            }
            if (t.kind() == '(') {
                Node inner = expr();
                expect(')');
                return inner;
            }
            if (t.kind() == 'w') {
                if (peek().kind() == '(') {
                    return aggregate(t.text());
                }
                return new Ref(identifier(t));
            }
            throw refused("unexpected '" + t.text() + "'");
        } finally {
            nesting--;
        }
    }

    private Node aggregate(String name) {
        Aggregation agg;
        try {
            agg = Aggregation.parse(name);
        } catch (IllegalArgumentException e) {
            throw refused("unknown function '" + name + "'");
        }
        expect('(');
        String field = null;
        if (peek().kind() == 'o' && peek().text().equals("*")) {
            next();
            if (agg != Aggregation.COUNT) {
                throw refused(agg.wire() + "(*) - only count counts rows");
            }
        } else {
            field = identifier(next());
        }
        Condition where = null;
        if (peek().kind() == ',') {
            next();
            where = or();
        }
        expect(')');
        return new Agg(agg, field, where);
    }

    private Condition or() {
        List<Condition> parts = new ArrayList<>(List.of(and()));
        while (peek().is("or")) {
            next();
            parts.add(and());
        }
        return parts.size() == 1 ? parts.get(0) : new Condition.Or(List.copyOf(parts));
    }

    private Condition and() {
        List<Condition> parts = new ArrayList<>(List.of(not()));
        while (peek().is("and")) {
            next();
            parts.add(not());
        }
        return parts.size() == 1 ? parts.get(0) : new Condition.And(List.copyOf(parts));
    }

    private Condition not() {
        if (++nesting > 50) {
            throw refused("nested too deeply");
        }
        try {
            if (peek().is("not")) {
                next();
                return new Condition.Not(not());
            }
            if (peek().kind() == '(') {
                next();
                Condition inner = or();
                expect(')');
                return inner;
            }
            return predicate();
        } finally {
            nesting--;
        }
    }

    private Condition predicate() {
        String field = identifier(next());
        Token t = next();
        if (t.is("is")) {
            boolean negated = peek().is("not");
            if (negated) {
                next();
            }
            if (!next().is("null")) {
                throw refused("expected null after is");
            }
            return new Condition.IsNull(field, negated);
        }
        boolean negated = false;
        if (t.is("not")) {
            negated = true;
            t = next();
        }
        if (t.is("in")) {
            expect('(');
            List<Object> values = new ArrayList<>();
            values.add(literal());
            while (peek().kind() == ',') {
                next();
                values.add(literal());
            }
            expect(')');
            return new Condition.In(field, negated, List.copyOf(values));
        }
        if (negated) {
            throw refused("expected in after not");
        }
        String op = t.is("like") ? "like" : t.kind() == 'o' ? (t.text().equals("<>") ? "!=" : t.text()) : null;
        if (op == null || !Condition.COMPARISONS.contains(op)) {
            throw refused("expected a comparison after '" + field + "'");
        }
        return new Condition.Compare(field, op, literal());
    }

    private Object literal() {
        Token t = next();
        if (t.kind() == 's') {
            return t.text();
        }
        if (t.kind() == 'n') {
            return new BigDecimal(t.text());
        }
        if (t.kind() == 'o' && t.text().equals("-") && peek().kind() == 'n') {
            return new BigDecimal(next().text()).negate();
        }
        if (t.is("true") || t.is("false")) {
            return Boolean.valueOf(t.text().toLowerCase(Locale.ROOT));
        }
        throw refused("expected a value, got '" + t.text() + "'");
    }

    private static final Set<String> RESERVED = Set.of("and", "or", "not", "in", "is", "null", "like", "true", "false");

    private static String identifier(Token t) {
        if (t.kind() != 'w' || RESERVED.contains(t.text().toLowerCase(Locale.ROOT))
                || !DatasetSemantics.IDENTIFIER.matcher(t.text()).matches()) {
            throw refused("expected a name, got '" + t.text() + "'");
        }
        return t.text();
    }

    private Token peek() {
        return tokens.get(pos);
    }

    private Token next() {
        Token t = tokens.get(pos);
        if (t.kind() != 'e') {
            pos++;
        }
        return t;
    }

    private void expect(char kind) {
        Token t = next();
        if (t.kind() != kind) {
            throw refused("expected '" + kind + "', got '" + t.text() + "'");
        }
    }

    /** Replaces every metric name by its parsed definition; refuses unknown names, cycles and deep nesting. */
    public static Node resolve(Node node, Function<String, Node> definitions) {
        return MetricResolver.resolve(node, definitions);
    }

    /** A resolved node held against the dataset's fields, with every literal typed; returns the typed node. */
    public static Node check(Node node, Function<String, DatasetSemantics.Field> fields, ZoneId zone) {
        return MetricResolver.check(node, fields, zone);
    }

    /** The condition with each literal coerced to its field's type. */
    public static Condition typed(Condition c, Function<String, DatasetSemantics.Field> fields, ZoneId zone) {
        return MetricResolver.typed(c, fields, zone);
    }

    /** Every field an expression reads (resolved node). */
    public static void fields(Node node, java.util.function.Consumer<String> out) {
        MetricResolver.fields(node, out);
    }

    static IllegalArgumentException refused(String why) {
        return new IllegalArgumentException("The metric expression was refused: " + why + ".");
    }
}
