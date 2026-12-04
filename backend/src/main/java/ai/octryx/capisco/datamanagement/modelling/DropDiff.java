package ai.octryx.capisco.datamanagement.modelling;

import java.util.List;
import java.util.Locale;
import java.util.Map;

import static ai.octryx.capisco.datamanagement.modelling.SchemaDiffMetadata.*;

/** Plans the removal of objects the model does not have, dependents first. */
final class DropDiff {

    private DropDiff() {
    }

    static void drops(Map<String, SchemaObject> wanted, Map<String, SchemaObject> live,
                              String schema, List<ChangeStep.Builder> steps,
                              SchemaFingerprint.Snapshot actual) {
        // Reverse of the creation order: what depends on something goes first.
        dropEach(wanted, live, SchemaObject.TRIGGER, steps, o ->
                new ChangeStep.Builder(ChangeStep.DROP_TRIGGER, o.key(),
                        "Drop trigger " + o.name())
                        .sql("DROP TRIGGER " + shortName(o.name()) + " ON "
                                + qualified(schema, o.name().substring(0, o.name().indexOf('.'))))
                        .classification(StepClassifier.INSTANT)
                        .cost(0, 0)
                        .destructive(o.name()));
        dropEach(wanted, live, SchemaObject.INDEX, steps, o ->
                new ChangeStep.Builder(ChangeStep.DROP_INDEX, o.key(), "Drop index " + o.name())
                        .sql("DROP INDEX CONCURRENTLY " + qualified(schema, o.name()))
                        .classification(StepClassifier.INSTANT)
                        .cost(0, 0)
                        .warn("An index can be rebuilt from the table, so this is the one"
                                + " removal that is not a loss of data - only of the time it"
                                + " takes to build again.")
                        .destructive(o.name()));
        dropEach(wanted, live, SchemaObject.CONSTRAINT, steps, o ->
                new ChangeStep.Builder(ChangeStep.DROP_CONSTRAINT, o.key(),
                        "Drop constraint " + o.name())
                        .sql("ALTER TABLE " + qualified(schema,
                                String.valueOf(o.facts().get("table")))
                                + " DROP CONSTRAINT " + shortName(o.name()))
                        .classification(StepClassifier.INSTANT)
                        .cost(0, 0)
                        .warn("Removing a constraint lets data in that could not get in before."
                                + " Putting it back later means proving every row that arrived"
                                + " in the meantime.")
                        .destructive(o.name()));
        dropEach(wanted, live, SchemaObject.COLUMN, steps, o -> {
            String table = String.valueOf(o.facts().get("table"));
            return new ChangeStep.Builder(ChangeStep.DROP_COLUMN, o.key(),
                    "Drop column " + o.name())
                    .sql("ALTER TABLE " + qualified(schema, table) + " DROP COLUMN "
                            + quote(shortName(o.name())))
                    .classification(StepClassifier.IRREVERSIBLE)
                    .cost(rowsOf(actual, table), bytesOf(actual, table))
                    .warn("The values in this column are gone. Postgres does not reclaim the"
                            + " space either - the column is marked dropped and the rows keep"
                            + " it until they are rewritten.")
                    .destructive(o.name());
        });
        dropEach(wanted, live, SchemaObject.FUNCTION, steps, o ->
                new ChangeStep.Builder(ChangeStep.DROP_FUNCTION, o.key(),
                        "Drop function " + o.name())
                        .sql("DROP FUNCTION " + qualified(schema, o.name()))
                        .classification(StepClassifier.INSTANT)
                        .cost(0, 0)
                        .warn("Anything that calls this function fails from the moment it is"
                                + " gone, and the modeller cannot see callers outside this"
                                + " schema.")
                        .destructive(o.name()));
        dropEach(wanted, live, SchemaObject.TABLE, steps, o ->
                new ChangeStep.Builder(ChangeStep.DROP_TABLE, o.key(), "Drop table " + o.name())
                        .sql("DROP TABLE " + qualified(schema, o.name()))
                        .classification(StepClassifier.IRREVERSIBLE)
                        .cost(asLong(o.facts().get("approxRows")), asLong(o.facts().get("bytes")))
                        .warn("Every row in this table is destroyed, and a partitioned table"
                                + " takes its partitions with it.")
                        .destructive(o.name()));
    }

    static void dropEach(Map<String, SchemaObject> wanted, Map<String, SchemaObject> live,
                                 String kind, List<ChangeStep.Builder> steps,
                                 java.util.function.Function<SchemaObject,
                                         ChangeStep.Builder> build) {
        for (SchemaObject object : of(live, kind)) {
            if (wanted.containsKey(object.key())) {
                continue;
            }
            /* A partition's copy of its parent's key belongs to the parent. */
            if (Boolean.TRUE.equals(object.facts().get("inherited"))) {
                continue;
            }
            /*
             * Anything else on a partition changes through its parent or the detach step, not
             * object by object.
             */
            if (Boolean.TRUE.equals(object.facts().get("onPartition"))
                    || isPartition(live, String.valueOf(object.facts().get("table")))) {
                continue;
            }
            if (SchemaObject.COLUMN.equals(kind)
                    && !wanted.containsKey(SchemaObject.TABLE + ":"
                    + String.valueOf(object.facts().get("table")).toLowerCase(Locale.ROOT))) {
                // Its table is going anyway; a column drop on top would be a
                // statement against something that no longer exists.
                continue;
            }
            steps.add(build.apply(object));
        }
    }
}
