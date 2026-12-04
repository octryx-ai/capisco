package ai.octryx.capisco.datamanagement.dataset.semantics;

import java.util.List;
import java.util.Set;
import java.util.function.Consumer;

/**
 * A row condition over dataset fields, as data - a chart filter or the condition of a metric's
 * aggregate ({@code count(*, status = 'cancelled')}).
 */
public sealed interface Condition {

    /** {@code =, !=, >, >=, <, <=, like}. */
    Set<String> COMPARISONS = Set.of("=", "!=", ">", ">=", "<", "<=", "like");

    record Compare(String field, String op, Object value) implements Condition {
    }

    record In(String field, boolean negated, List<Object> values) implements Condition {
    }

    record Between(String field, Object low, Object high) implements Condition {
    }

    record IsNull(String field, boolean negated) implements Condition {
    }

    record And(List<Condition> parts) implements Condition {
    }

    record Or(List<Condition> parts) implements Condition {
    }

    record Not(Condition inner) implements Condition {
    }

    /** Every field the condition reads. */
    default void fields(Consumer<String> out) {
        switch (this) {
            case Compare c -> out.accept(c.field());
            case In c -> out.accept(c.field());
            case Between c -> out.accept(c.field());
            case IsNull c -> out.accept(c.field());
            case And c -> c.parts().forEach(p -> p.fields(out));
            case Or c -> c.parts().forEach(p -> p.fields(out));
            case Not c -> c.inner().fields(out);
        }
    }

    /**
     * Checks the condition against the dataset: known fields, an operator that fits the type, and on a personal field
     * nothing but {@code is null} / {@code is not null} - comparing a personal value would let a chart probe for it.
     *
     * @throws IllegalArgumentException with the reason
     */
    default void check(java.util.function.Function<String, DatasetSemantics.Field> fields) {
        switch (this) {
            case Compare c -> {
                DatasetSemantics.Field f = valueField(fields, c.field());
                if (!COMPARISONS.contains(c.op())) {
                    throw new IllegalArgumentException("Unknown operator '" + c.op() + "'.");
                }
                if (c.op().equals("like") && f.type() != FieldType.TEXT) {
                    throw new IllegalArgumentException("like needs a text field: " + f.name());
                }
                if (f.type() == FieldType.BOOLEAN && !(c.op().equals("=") || c.op().equals("!="))) {
                    throw new IllegalArgumentException("A boolean field takes = or != only: " + f.name());
                }
            }
            case In c -> valueField(fields, c.field());
            case Between c -> {
                DatasetSemantics.Field f = valueField(fields, c.field());
                if (f.type() == FieldType.BOOLEAN) {
                    throw new IllegalArgumentException("between needs a number, time or text field: " + f.name());
                }
            }
            case IsNull c -> DatasetSemantics.require(fields, c.field());
            case And c -> c.parts().forEach(p -> p.check(fields));
            case Or c -> c.parts().forEach(p -> p.check(fields));
            case Not c -> c.inner().check(fields);
        }
    }

    private static DatasetSemantics.Field valueField(java.util.function.Function<String, DatasetSemantics.Field> fields,
                                                     String name) {
        DatasetSemantics.Field f = DatasetSemantics.require(fields, name);
        if (f.personal()) {
            throw new PersonalFieldException(f, "The personal field '" + name
                    + "' can only be tested with is null / is not null.");
        }
        return f;
    }
}
