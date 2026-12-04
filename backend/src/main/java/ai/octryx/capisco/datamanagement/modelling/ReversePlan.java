package ai.octryx.capisco.datamanagement.modelling;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The way back from a plan, and above all the verdict whether there is one. */
public final class ReversePlan {

    private ReversePlan() {
    }

    public static final String REVERSIBLE = "REVERSIBLE";
    public static final String STRUCTURE_ONLY = "STRUCTURE_ONLY";
    public static final String MAY_FAIL = "MAY_FAIL";
    public static final String NO_WAY_BACK = "NO_WAY_BACK";

    /** @param verdict one of the four above @param statements what would be run. Empty for NO_WAY_BACK. */
    public record Step(int ordinal, String undoes, String verdict, List<String> statements,
                       String reading, String loses) {

        public Map<String, Object> asMap() {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ordinal", ordinal);
            out.put("undoes", undoes);
            out.put("verdict", verdict);
            out.put("statements", statements);
            out.put("reading", reading);
            out.put("loses", loses);
            return out;
        }
    }

    public record Result(List<Step> steps, String reading, boolean complete) {

        public Map<String, Object> asMap() {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("steps", steps.stream().map(Step::asMap).toList());
            out.put("stepCount", steps.size());
            out.put("complete", complete);
            out.put("message", reading);
            return out;
        }
    }

    /**
     * Works out the way back from a plan's steps and the state before it, in reverse order because
     * dependencies run backwards.
     */
    public static Result of(List<ChangeStep> steps, Map<String, SchemaObject> before,
                            String schema) {
        List<Step> reverse = new ArrayList<>();
        int ordinal = 1;
        for (int i = steps.size() - 1; i >= 0; i--) {
            Step step = reverseOf(steps.get(i), before, schema, ordinal);
            if (step != null) {
                reverse.add(step);
                ordinal++;
            }
        }
        boolean complete = reverse.stream().allMatch(s -> REVERSIBLE.equals(s.verdict()));
        return new Result(reverse, reading(reverse, complete), complete);
    }

    private static Step reverseOf(ChangeStep step, Map<String, SchemaObject> before,
                                  String schema, int ordinal) {
        String key = step.objectKey();
        String name = key.contains(":") ? key.substring(key.indexOf(':') + 1) : key;
        // Not lower-cased: the key's kind is upper-case by construction.
        SchemaObject previous = before.get(key);

        return switch (step.action()) {
            case ChangeStep.CREATE_INDEX -> new Step(ordinal, step.description(), REVERSIBLE,
                    List.of("DROP INDEX CONCURRENTLY " + q(schema) + "." + q(shortName(name))),
                    "Dropping an index puts the table back exactly as it was - an index holds no"
                            + " data of its own.", null);

            case ChangeStep.DROP_INDEX -> previous == null
                    ? noWayBack(ordinal, step, "The index's definition was not recorded, so it"
                            + " cannot be rebuilt from here.")
                    : new Step(ordinal, step.description(), REVERSIBLE,
                            List.of(concurrent(previous.definition())),
                            "The index is rebuilt from its own definition. It costs the time to"
                                    + " build, and nothing else.", null);

            case ChangeStep.ADD_CONSTRAINT -> new Step(ordinal, step.description(), REVERSIBLE,
                    List.of("ALTER TABLE " + q(schema) + "." + q(tableOf(name))
                            + " DROP CONSTRAINT " + shortName(name)),
                    "Removing a constraint always succeeds and changes no data.", null);

            case ChangeStep.DROP_CONSTRAINT -> previous == null
                    ? noWayBack(ordinal, step, "The constraint's definition was not recorded.")
                    : new Step(ordinal, step.description(), MAY_FAIL,
                            List.of("ALTER TABLE " + q(schema) + "." + q(tableOf(name))
                                            + " ADD CONSTRAINT " + shortName(name) + " "
                                            + previous.definition() + " NOT VALID",
                                    "ALTER TABLE " + q(schema) + "." + q(tableOf(name))
                                            + " VALIDATE CONSTRAINT " + shortName(name)),
                            "The constraint is put back - but only if the data still satisfies"
                                    + " it. While it was gone, rows could arrive that it forbids,"
                                    + " and then the validation refuses and the constraint stays"
                                    + " unproven.",
                            "nothing, but it can be refused");

            case ChangeStep.ADD_COLUMN -> new Step(ordinal, step.description(), STRUCTURE_ONLY,
                    List.of("ALTER TABLE " + q(schema) + "." + q(tableOf(name))
                            + " DROP COLUMN " + q(shortName(name))),
                    "The column goes away again. Anything written into it since the plan ran goes"
                            + " with it - which on a column that has been in use is not a"
                            + " rollback but a second data loss.",
                    "whatever was written into " + name + " in the meantime");

            case ChangeStep.DROP_COLUMN -> previous == null
                    ? noWayBack(ordinal, step, "The column's type was not recorded.")
                    : new Step(ordinal, step.description(), STRUCTURE_ONLY,
                            List.of("ALTER TABLE " + q(schema) + "." + q(tableOf(name))
                                    + " ADD COLUMN " + q(shortName(name)) + " "
                                    + typeOnly(previous.definition())),
                            "The column comes back empty. Its values are gone - dropping a column"
                                    + " does not keep them anywhere, so nothing can put them"
                                    + " back except a restore from backup.",
                            "every value that was in " + name);

            case ChangeStep.ALTER_COLUMN -> previous == null
                    ? noWayBack(ordinal, step, "The column's previous type was not recorded.")
                    : new Step(ordinal, step.description(), MAY_FAIL,
                            List.of("ALTER TABLE " + q(schema) + "." + q(tableOf(name))
                                    + " ALTER COLUMN " + q(shortName(name)) + " TYPE "
                                    + typeOnly(previous.definition()) + " USING "
                                    + q(shortName(name)) + "::" + typeOnly(previous.definition())),
                            "Going back to " + typeOnly(previous.definition()) + " is another rewrite"
                                    + " of the whole table, and it fails on any value that no"
                                    + " longer fits - which is exactly what a widening was for.",
                            "any value that does not fit the old type");

            case ChangeStep.CREATE_TABLE -> new Step(ordinal, step.description(), STRUCTURE_ONLY,
                    List.of("DROP TABLE " + q(schema) + "." + q(shortName(name))),
                    "The table goes away with everything written into it since.",
                    "every row in " + shortName(name));

            case ChangeStep.DROP_TABLE -> noWayBack(ordinal, step,
                    "A dropped table cannot be reconstructed from a plan. Its rows are only in a"
                            + " backup, and its shape is only in the model it was described by.");

            case ChangeStep.CREATE_PARTITION -> new Step(ordinal, step.description(),
                    STRUCTURE_ONLY,
                    List.of("DROP TABLE " + q(schema) + "." + q(leafOf(name))),
                    "The partition goes away with whatever landed in it. Detaching instead keeps"
                            + " the rows in a table of their own.",
                    "every row that landed in " + leafOf(name));

            case ChangeStep.DETACH_PARTITION -> new Step(ordinal, step.description(), REVERSIBLE,
                    List.of("ALTER TABLE " + q(schema) + "." + q(parentOf(name))
                            + " ATTACH PARTITION " + q(schema) + "." + q(leafOf(name))
                            + " " + boundOf(previous)),
                    "A detached partition still holds its rows, so attaching it again really is"
                            + " the way back.",
                    previous == null ? "the bounds have to be supplied by hand" : null);

            case ChangeStep.CREATE_SEQUENCE -> new Step(ordinal, step.description(), REVERSIBLE,
                    List.of("DROP SEQUENCE " + q(schema) + "." + q(shortName(name))),
                    "A sequence created by this plan holds nothing anybody needs.", null);

            case ChangeStep.CREATE_FUNCTION -> previous == null
                    ? new Step(ordinal, step.description(), REVERSIBLE,
                            List.of("DROP FUNCTION " + q(schema) + "." + shortName(name)),
                            "The function was new, so dropping it restores the state exactly.",
                            null)
                    : new Step(ordinal, step.description(), REVERSIBLE,
                            List.of(previous.definition()),
                            "The previous body is put back as it stood. Whatever calls it calls"
                                    + " the old one again from the next statement.", null);

            case ChangeStep.CREATE_TRIGGER -> new Step(ordinal, step.description(),
                    previous == null ? REVERSIBLE : REVERSIBLE,
                    previous == null
                            ? List.of("DROP TRIGGER " + shortName(name) + " ON " + q(schema) + "."
                                    + q(tableOf(name)))
                            : List.of("DROP TRIGGER IF EXISTS " + shortName(name) + " ON "
                                            + q(schema) + "." + q(tableOf(name)),
                                    previous.definition()),
                    "A trigger carries no data. Between the drop and the create there is a moment"
                            + " in which it does not fire.", null);

            case ChangeStep.OWN_SEQUENCE, ChangeStep.REFUSED -> null;

            default -> noWayBack(ordinal, step,
                    "No reverse is defined for this kind of step, so there is no script to"
                            + " offer. Saying so is better than offering something that looks"
                            + " like one.");
        };
    }

    private static Step noWayBack(int ordinal, ChangeStep step, String why) {
        return new Step(ordinal, step.description(), NO_WAY_BACK, List.of(), why,
                "everything this step removed");
    }

    /** The sentence somebody reads before deciding to apply. */
    private static String reading(List<Step> steps, boolean complete) {
        if (steps.isEmpty()) {
            return "There is nothing to undo - this plan does not change anything that can be"
                    + " changed back.";
        }
        if (complete) {
            return "Every step of this plan can be undone completely. The way back costs the"
                    + " same kind of work as the way out - an index has to be rebuilt, a"
                    + " constraint re-validated - but nothing is lost.";
        }
        long structure = steps.stream().filter(s -> STRUCTURE_ONLY.equals(s.verdict())).count();
        long mayFail = steps.stream().filter(s -> MAY_FAIL.equals(s.verdict())).count();
        long none = steps.stream().filter(s -> NO_WAY_BACK.equals(s.verdict())).count();

        List<String> parts = new ArrayList<>();
        if (none > 0) {
            parts.add(none + " step" + (none == 1 ? " has" : "s have") + " no way back at all");
        }
        if (structure > 0) {
            parts.add(structure + " would bring the shape back but not the data");
        }
        if (mayFail > 0) {
            parts.add(mayFail + " could be refused by the data that arrived in the meantime");
        }
        return "This plan cannot be fully undone: " + String.join(", ", parts)
                + ". Whatever is not listed as reversible needs a backup, and the moment to"
                + " check that you have one is now rather than afterwards.";
    }

    // ------------------------------------------------------------ small bits

    private static String concurrent(String definition) {
        return definition
                .replaceFirst("(?i)^CREATE UNIQUE INDEX ", "CREATE UNIQUE INDEX CONCURRENTLY ")
                .replaceFirst("(?i)^CREATE INDEX ", "CREATE INDEX CONCURRENTLY ");
    }

    /** The type out of a column definition, without nullability or default. */
    private static String typeOnly(String definition) {
        String work = definition.replace(" IDENTITY", "").replace(" GENERATED", "");
        int at = work.indexOf(" DEFAULT ");
        if (at >= 0) {
            work = work.substring(0, at);
        }
        return work.replaceAll("\\s+NOT NULL$", "").replaceAll("\\s+NULL$", "").trim();
    }

    private static String boundOf(SchemaObject partition) {
        if (partition == null) {
            return "FOR VALUES /* the bounds are not recorded - fill these in */";
        }
        return partition.definition().replaceFirst("(?i)^PARTITION OF \\S+\\s*", "");
    }

    private static String tableOf(String name) {
        int dot = name.indexOf('.');
        return dot < 0 ? name : name.substring(0, dot);
    }

    private static String shortName(String name) {
        int dot = name.lastIndexOf('.');
        return dot < 0 ? name : name.substring(dot + 1);
    }

    private static String parentOf(String name) {
        int slash = name.indexOf('/');
        return slash < 0 ? name : name.substring(0, slash);
    }

    private static String leafOf(String name) {
        int slash = name.indexOf('/');
        return slash < 0 ? name : name.substring(slash + 1);
    }

    private static String q(String identifier) {
        return identifier.matches("[a-z_][a-z0-9_]*") ? identifier : "\"" + identifier + "\"";
    }
}
