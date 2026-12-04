package ai.octryx.capisco.datamanagement.modelling;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.datamanagement.modelling.SchemaDiffMetadata.*;

/** Plans the schema's own types, sequences, functions and triggers. */
final class TypeDiff {

    private TypeDiff() {
    }

    /** The schema's own types, planned first because columns can be declared with them. */
    static void types(Map<String, SchemaObject> wanted, Map<String, SchemaObject> live,
                              String schema, List<ChangeStep.Builder> steps) {
        for (SchemaObject type : of(wanted, SchemaObject.TYPE)) {
            SchemaObject existing = live.get(type.key());
            if (existing == null) {
                steps.add(new ChangeStep.Builder(ChangeStep.CREATE_TYPE, type.key(),
                        "Create " + type.facts().getOrDefault("kind", "type") + " " + type.name())
                        .sql(type.definition())
                        .classification(StepClassifier.INSTANT)
                        .cost(0, 0));
                continue;
            }
            if (existing.hash().equals(type.hash())) {
                continue;
            }

            List<String> added = addedEnumValues(existing.definition(), type.definition());
            if (!added.isEmpty() && droppedEnumValues(existing.definition(),
                    type.definition()).isEmpty()) {
                ChangeStep.Builder step = new ChangeStep.Builder(ChangeStep.ALTER_TYPE,
                        type.key(), "Add " + added.size() + " value(s) to " + type.name())
                        .classification(StepClassifier.INSTANT)
                        .cost(0, 0);
                for (String value : added) {
                    step.sql("ALTER TYPE " + qualified(schema, type.name()) + " ADD VALUE "
                            + value);
                }
                step.warn("Adding a value to an enum is quick and cannot be undone - there is no"
                        + " statement that removes one. Everything that reads this column has to"
                        + " cope with the new value from the moment it exists.");
                steps.add(step);
                continue;
            }

            steps.add(new ChangeStep.Builder(ChangeStep.REFUSED, type.key(),
                    "Changing " + type.name() + " is not a step in a plan")
                    .classification(StepClassifier.NOT_IN_PLACE)
                    .warn("Here: " + existing.definition())
                    .warn("Wanted: " + type.definition())
                    .warn("A type that something is declared with cannot be replaced in place."
                            + " An enum has no statement that removes a value, and a domain"
                            + " cannot be redefined wholesale - the only route is to drop it,"
                            + " which drops every column that uses it, and rebuild. That is a"
                            + " migration with its own plan.")
                    .warn("Adding values to an enum IS a step, and is offered as one. This"
                            + " difference is more than that."));
        }
    }

    /** Values the wanted enum has and the live one does not. */
    static List<String> addedEnumValues(String live, String wanted) {
        List<String> out = new ArrayList<>(enumValues(wanted));
        out.removeAll(enumValues(live));
        return out;
    }

    static List<String> droppedEnumValues(String live, String wanted) {
        List<String> out = new ArrayList<>(enumValues(live));
        out.removeAll(enumValues(wanted));
        return out;
    }

    /** The quoted labels of an "AS ENUM (...)" definition, in order. */
    static List<String> enumValues(String definition) {
        java.util.regex.Matcher body = java.util.regex.Pattern
                .compile("(?is)AS\\s+ENUM\\s*\\((.*)\\)\\s*$").matcher(definition);
        if (!body.find()) {
            return List.of();
        }
        List<String> values = new ArrayList<>();
        java.util.regex.Matcher each = java.util.regex.Pattern.compile("'(?:[^']|'')*'")
                .matcher(body.group(1));
        while (each.find()) {
            values.add(each.group());
        }
        return values;
    }

    /**
     * The sequences a table's defaults point at. Planned before the tables, and owned by their
     * column afterwards.
     */
    static void sequences(Map<String, SchemaObject> wanted,
                                  Map<String, SchemaObject> live, String schema,
                                  List<ChangeStep.Builder> steps) {
        for (SchemaObject sequence : of(wanted, SchemaObject.SEQUENCE)) {
            if (live.containsKey(sequence.key())) {
                continue;
            }
            Object table = sequence.facts().get("ownedTable");
            Object column = sequence.facts().get("ownedColumn");
            ChangeStep.Builder step = new ChangeStep.Builder(ChangeStep.CREATE_SEQUENCE,
                    sequence.key(), "Create sequence " + sequence.name())
                    .sql("CREATE SEQUENCE " + qualified(schema, sequence.name()) + " AS "
                            + sequence.definition())
                    .classification(StepClassifier.INSTANT)
                    .cost(0, 0);
            if (table != null && column != null) {
                step.warn("Owned by " + table + "." + column + " in a later step, so it"
                        + " disappears with that column rather than outliving it.");
            }
            steps.add(step);
        }
    }

    /** Hands each sequence to its owning column, in a pass after the tables exist. */
    static void sequenceOwnership(Map<String, SchemaObject> wanted,
                                          Map<String, SchemaObject> live, String schema,
                                          List<ChangeStep.Builder> steps) {
        for (SchemaObject sequence : of(wanted, SchemaObject.SEQUENCE)) {
            if (live.containsKey(sequence.key())) {
                continue;
            }
            Object table = sequence.facts().get("ownedTable");
            Object column = sequence.facts().get("ownedColumn");
            if (table == null || column == null) {
                continue;
            }
            steps.add(new ChangeStep.Builder(ChangeStep.OWN_SEQUENCE, sequence.key(),
                    "Hand " + sequence.name() + " to " + table + "." + column)
                    .sql("ALTER SEQUENCE " + qualified(schema, sequence.name()) + " OWNED BY "
                            + qualified(schema, String.valueOf(table)) + "."
                            + quote(String.valueOf(column)))
                    .classification(StepClassifier.INSTANT)
                    .cost(0, 0));
        }
    }

    static void functions(Map<String, SchemaObject> wanted,
                                  Map<String, SchemaObject> live,
                                  List<ChangeStep.Builder> steps) {
        for (SchemaObject function : of(wanted, SchemaObject.FUNCTION)) {
            SchemaObject existing = live.get(function.key());
            if (existing != null && existing.hash().equals(function.hash())) {
                continue;
            }
            steps.add(new ChangeStep.Builder(ChangeStep.CREATE_FUNCTION, function.key(),
                    (existing == null ? "Create function " : "Replace function ") + function.name())
                    .sql(function.definition())
                    .classification(StepClassifier.INSTANT)
                    .cost(0, 0)
                    .warn(existing == null ? "New function."
                            : "This replaces a body that is already there. Whatever calls it"
                                    + " calls the new one from the next statement onwards -"
                                    + " including anything running right now."));
        }
    }

    static void triggers(Map<String, SchemaObject> wanted, Map<String, SchemaObject> live,
                                 List<ChangeStep.Builder> steps) {
        for (SchemaObject trigger : of(wanted, SchemaObject.TRIGGER)) {
            SchemaObject existing = live.get(trigger.key());
            if (existing != null && existing.hash().equals(trigger.hash())) {
                continue;
            }
            ChangeStep.Builder step = new ChangeStep.Builder(ChangeStep.CREATE_TRIGGER,
                    trigger.key(), (existing == null ? "Create trigger " : "Replace trigger ")
                    + trigger.name())
                    .classification(StepClassifier.INSTANT)
                    .cost(0, 0);
            if (existing != null) {
                // CREATE OR REPLACE TRIGGER needs Postgres 14, so the trigger is dropped and
                // created.
                String table = trigger.name().substring(0, trigger.name().indexOf('.'));
                step.sql("DROP TRIGGER IF EXISTS " + shortName(trigger.name()) + " ON " + table)
                        .warn("Between the drop and the create there is a moment in which the"
                                + " trigger does not fire. On a table taking writes, run this"
                                + " when it is quiet.");
            }
            step.sql(trigger.definition());
            steps.add(step);
        }
    }
}
