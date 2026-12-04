package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression.Agg;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression.Bin;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression.Neg;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression.Node;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression.Num;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression.Ref;

import java.time.ZoneId;
import java.util.HashSet;
import java.util.Set;
import java.util.function.Function;

import static ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression.MAX_DEPTH;

/** Resolves metric references and holds a resolved expression against the dataset's fields. */
final class MetricResolver {
    private MetricResolver() {
    }

    /** Replaces every metric name by its parsed definition; refuses unknown names, cycles and deep nesting. */
    static Node resolve(Node node, Function<String, Node> definitions) {
        return resolve(node, definitions, new HashSet<>(), 0);
    }

    private static Node resolve(Node node, Function<String, Node> definitions, Set<String> path, int depth) {
        return switch (node) {
            case Num n -> n;
            case Agg a -> a;
            case Neg n -> new Neg(resolve(n.inner(), definitions, path, depth));
            case Bin b -> new Bin(b.op(), resolve(b.left(), definitions, path, depth),
                    resolve(b.right(), definitions, path, depth));
            case Ref r -> {
                if (depth >= MAX_DEPTH) {
                    throw new IllegalArgumentException("Metrics refer to each other more than " + MAX_DEPTH + " levels deep.");
                }
                if (!path.add(r.metric())) {
                    throw new IllegalArgumentException("The metric '" + r.metric() + "' refers to itself.");
                }
                Node definition = definitions.apply(r.metric());
                if (definition == null) {
                    throw new IllegalArgumentException("Unknown metric or field '" + r.metric()
                            + "' (fields stand inside an aggregate, e.g. sum(" + r.metric() + ")).");
                }
                Node out = resolve(definition, definitions, path, depth + 1);
                path.remove(r.metric());
                yield out;
            }
        };
    }

    /**
     * A resolved node held against the dataset: every field known, every aggregate allowed for its field (a personal
     * field only counted), every condition checked and its literals typed for their field. Returns the typed node.
     */
    static Node check(Node node, Function<String, DatasetSemantics.Field> fields, ZoneId zone) {
        return switch (node) {
            case Num n -> n;
            case Neg n -> new Neg(check(n.inner(), fields, zone));
            case Bin b -> new Bin(b.op(), check(b.left(), fields, zone), check(b.right(), fields, zone));
            case Ref r -> throw new IllegalStateException("resolve before check: " + r.metric());
            case Agg a -> {
                if (a.field() != null) {
                    DatasetSemantics.Field f = DatasetSemantics.require(fields, a.field());
                    String why = a.aggregation().refusal(f.type(), f.personal());
                    if (why != null) {
                        String text = a.aggregation().wire() + "(" + f.name() + "): " + why + ".";
                        throw f.personal() && !a.aggregation().counts ? new PersonalFieldException(f, text)
                                : new IllegalArgumentException(text);
                    }
                }
                Condition where = a.where() == null ? null : typed(a.where(), fields, zone);
                if (where != null) {
                    where.check(fields);
                }
                yield new Agg(a.aggregation(), a.field(), where);
            }
        };
    }

    /** The condition with each literal coerced to its field's type. */
    static Condition typed(Condition c, Function<String, DatasetSemantics.Field> fields, ZoneId zone) {
        return switch (c) {
            case Condition.Compare x -> new Condition.Compare(x.field(), x.op(),
                    DatasetFieldCoercion.coerce(DatasetSemantics.require(fields, x.field()).type(), x.value(), zone));
            case Condition.In x -> new Condition.In(x.field(), x.negated(), x.values().stream()
                    .map(v -> DatasetFieldCoercion.coerce(DatasetSemantics.require(fields, x.field()).type(), v, zone)).toList());
            case Condition.Between x -> {
                FieldType t = DatasetSemantics.require(fields, x.field()).type();
                yield new Condition.Between(x.field(), DatasetFieldCoercion.coerce(t, x.low(), zone), DatasetFieldCoercion.coerce(t, x.high(), zone));
            }
            case Condition.IsNull x -> x;
            case Condition.And x -> new Condition.And(x.parts().stream().map(p -> typed(p, fields, zone)).toList());
            case Condition.Or x -> new Condition.Or(x.parts().stream().map(p -> typed(p, fields, zone)).toList());
            case Condition.Not x -> new Condition.Not(typed(x.inner(), fields, zone));
        };
    }

    /** Every field an expression reads (resolved node). */
    static void fields(Node node, java.util.function.Consumer<String> out) {
        switch (node) {
            case Agg a -> {
                if (a.field() != null) out.accept(a.field());
                if (a.where() != null) a.where().fields(out);
            }
            case Neg n -> fields(n.inner(), out);
            case Bin b -> {
                fields(b.left(), out);
                fields(b.right(), out);
            }
            case Num n -> { }
            case Ref r -> { }
        }
    }
}
