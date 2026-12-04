package ai.octryx.capisco.datamanagement.modelling;

import java.util.List;
import java.util.Locale;
import java.util.Map;

import static ai.octryx.capisco.datamanagement.modelling.SchemaDiffMetadata.*;

/** Plans constraints and indexes in their non-blocking form where the table holds rows. */
final class KeyDiff {

    private KeyDiff() {
    }

    static void constraints(Map<String, SchemaObject> wanted,
                                    Map<String, SchemaObject> live, String schema,
                                    List<ChangeStep.Builder> steps,
                                    Map<String, SchemaObject> newTables,
                                    SchemaFingerprint.Snapshot actual) {
        for (SchemaObject constraint : of(wanted, SchemaObject.CONSTRAINT)) {
            if (live.containsKey(constraint.key())
                    || Boolean.TRUE.equals(constraint.facts().get("inherited"))) {
                continue;
            }
            String table = String.valueOf(constraint.facts().get("table"));
            String name = shortName(constraint.name());
            String qualified = qualified(schema, table);
            boolean freshTable = newTables.containsKey(table);
            long rows = freshTable ? 0 : rowsOf(actual, table);
            String type = String.valueOf(constraint.facts().get("type"));

            ChangeStep.Builder step = new ChangeStep.Builder(ChangeStep.ADD_CONSTRAINT,
                    constraint.key(), "Add constraint " + constraint.name())
                    .cost(rows, freshTable ? 0 : bytesOf(actual, table));

            boolean provable = "f".equals(type) || "c".equals(type);
            if (provable && rows > 0) {
                /*
                 * NOT VALID takes the exclusive lock for metadata only, and VALIDATE scans under a
                 * lock that lets writers through.
                 */
                step.sql("ALTER TABLE " + qualified + " ADD CONSTRAINT " + name + " "
                        + constraint.definition() + " NOT VALID");

                /*
                 * On a partitioned table, one partition at a time. A single VALIDATE on the parent
                 * walks every partition while holding its lock for the whole walk.
                 */
                List<String> leaves = partitioned(actual, table)
                        ? leavesOf(actual, table) : List.of();
                for (String leaf : leaves) {
                    step.sql("ALTER TABLE " + qualified(schema, leaf) + " VALIDATE CONSTRAINT "
                            + name);
                }
                step.sql("ALTER TABLE " + qualified + " VALIDATE CONSTRAINT " + name)
                        .classification(StepClassifier.SCAN)
                        .warn("Added unvalidated and then validated, so the scan of " + rows
                                + " rows does not block writes. Between the two statements the"
                                + " constraint holds for new rows and is unproven for old"
                                + " ones - which is a state the drift report will show.");
                if (!leaves.isEmpty()) {
                    step.warn("Validated one partition at a time (" + leaves.size() + " of them)"
                            + " rather than in a single pass over the parent. Each partition is"
                            + " a short scan of its own, and the parent's final check skips the"
                            + " ones already proven.");
                }
            } else {
                step.sql("ALTER TABLE " + qualified + " ADD CONSTRAINT " + name + " "
                        + constraint.definition());
                boolean buildsIndex = "p".equals(type) || "u".equals(type);
                step.classification(freshTable || rows == 0 ? StepClassifier.INSTANT
                        : buildsIndex ? StepClassifier.LOCKING : StepClassifier.INSTANT);
                if (buildsIndex && rows > 0) {
                    step.warn("A primary or unique key builds its index while holding the table"
                            + " against writes. On a table this size consider creating the"
                            + " unique index concurrently first and adding the constraint"
                            + " USING INDEX.");
                }
            }
            steps.add(step);
        }
    }

    static void indexes(Map<String, SchemaObject> wanted, Map<String, SchemaObject> live,
                                String schema, List<ChangeStep.Builder> steps,
                                Map<String, SchemaObject> newTables,
                                SchemaFingerprint.Snapshot actual) {
        for (SchemaObject index : of(wanted, SchemaObject.INDEX)) {
            if (live.containsKey(index.key())
                    || Boolean.TRUE.equals(index.facts().get("inherited"))) {
                continue;
            }
            String table = String.valueOf(index.facts().get("table"));
            /*
             * An index that backs a constraint comes with ADD CONSTRAINT and is not created on its
             * own.
             */
            if (wanted.containsKey(SchemaObject.CONSTRAINT + ":"
                    + (table + "." + shortName(index.name())).toLowerCase(Locale.ROOT))) {
                continue;
            }
            boolean freshTable = newTables.containsKey(table);
            long rows = freshTable ? 0 : rowsOf(actual, table);
            boolean partitioned = partitioned(actual, table);

            ChangeStep.Builder step = new ChangeStep.Builder(ChangeStep.CREATE_INDEX, index.key(),
                    "Create index " + index.name())
                    .cost(rows, freshTable ? 0 : bytesOf(actual, table));

            if (freshTable || rows == 0) {
                // Nothing to scan and nobody to block: the plain form is the
                // right one, and it can run inside the plan's transaction.
                step.sql(index.definition()).classification(StepClassifier.INSTANT);
            } else if (partitioned) {
                /*
                 * CONCURRENTLY is not allowed on a partitioned table, so each leaf is indexed
                 * concurrently and attached to an empty parent index.
                 */
                List<String> leaves = leavesOf(actual, table);
                for (String leaf : leaves) {
                    step.sql(concurrent(index.definition())
                            .replaceFirst("(?i)\\bON\\s+(\\S+\\.)?" + java.util.regex.Pattern
                                    .quote(table) + "\\b", "ON " + qualified(schema, leaf))
                            .replaceFirst("(?i)(CREATE (UNIQUE )?INDEX CONCURRENTLY )"
                                            + java.util.regex.Pattern.quote(shortName(index.name())),
                                    "$1" + shortName(index.name()) + "_" + leaf));
                }
                step.sql(index.definition().replaceFirst("(?i)\\bON\\s+", "ON ONLY "));
                for (String leaf : leaves) {
                    step.sql("ALTER INDEX " + qualified(schema, shortName(index.name()))
                            + " ATTACH PARTITION "
                            + qualified(schema, shortName(index.name()) + "_" + leaf));
                }
                step.classification(StepClassifier.SCAN)
                        .warn("Built one partition at a time so that no single statement holds"
                                + " the whole table. Each leaf index is created concurrently and"
                                + " then attached; the parent's index counts as valid once every"
                                + " leaf is attached.")
                        .warn("CONCURRENTLY cannot run inside a transaction, so these statements"
                                + " are applied one by one. A failure leaves an invalid index"
                                + " behind that has to be dropped before retrying - the plan"
                                + " says which one.");
            } else {
                step.sql(concurrent(index.definition()))
                        .classification(StepClassifier.SCAN)
                        .warn("Created concurrently, so writes are not blocked. It takes longer"
                                + " than the plain form, cannot run inside a transaction, and a"
                                + " failure leaves an invalid index that has to be dropped and"
                                + " retried.");
            }
            steps.add(step);
        }
    }

    /** The concurrent form of an index definition, whether or not it is unique. */
    static String concurrent(String definition) {
        return definition
                .replaceFirst("(?i)^CREATE UNIQUE INDEX ", "CREATE UNIQUE INDEX CONCURRENTLY ")
                .replaceFirst("(?i)^CREATE INDEX ", "CREATE INDEX CONCURRENTLY ");
    }
}
