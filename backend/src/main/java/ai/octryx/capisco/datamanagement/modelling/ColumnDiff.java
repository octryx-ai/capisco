package ai.octryx.capisco.datamanagement.modelling;

import java.util.List;
import java.util.Locale;
import java.util.Map;

import static ai.octryx.capisco.datamanagement.modelling.SchemaDiffMetadata.*;

/** Plans added and changed columns with the lock each change takes. */
final class ColumnDiff {

    private ColumnDiff() {
    }

    static void columns(Map<String, SchemaObject> wanted, Map<String, SchemaObject> live,
                                String schema, List<ChangeStep.Builder> steps,
                                Map<String, SchemaObject> newTables,
                                SchemaFingerprint.Snapshot actual) {
        for (SchemaObject column : of(wanted, SchemaObject.COLUMN)) {
            String table = String.valueOf(column.facts().get("table"));
            if (newTables.containsKey(table) || isPartition(wanted, table)) {
                /*
                 * A partition gets its parent's columns when attached, so they are never planned
                 * separately.
                 */
                continue;
            }
            SchemaObject existing = live.get(column.key());
            Column want = Column.of(column);
            if (existing == null) {
                steps.add(addColumn(column, want, table, schema, actual));
                continue;
            }
            Column have = Column.of(existing);
            if (want.sql().equalsIgnoreCase(have.sql())) {
                continue;
            }
            steps.add(alterColumn(column, want, have, table, schema, actual));
        }
    }

    static ChangeStep.Builder addColumn(SchemaObject column, Column want, String table,
                                                String schema,
                                                SchemaFingerprint.Snapshot actual) {
        long rows = rowsOf(actual, table);
        ChangeStep.Builder step = new ChangeStep.Builder(ChangeStep.ADD_COLUMN, column.key(),
                "Add column " + column.name())
                .sql("ALTER TABLE " + qualified(schema, table) + " ADD COLUMN "
                        + quote(shortName(column.name())) + " " + want.sql())
                .cost(rows, bytesOf(actual, table));

        if (want.notNull() && want.defaultValue() == null) {
            /* This statement fails outright on a table that holds rows, after taking the lock. */
            step.classification(rows > 0 ? StepClassifier.REWRITE : StepClassifier.INSTANT)
                    .warn("NOT NULL without a default cannot be added to a table that already"
                            + " holds rows - Postgres has nothing to put in them. Give the"
                            + " column a default, or add it nullable, fill it, and set NOT NULL"
                            + " afterwards.");
        } else if (want.notNull()) {
            step.classification(StepClassifier.INSTANT_SINCE_PG11);
        } else {
            step.classification(StepClassifier.INSTANT);
        }
        return step;
    }

    static ChangeStep.Builder alterColumn(SchemaObject column, Column want, Column have,
                                                  String table, String schema,
                                                  SchemaFingerprint.Snapshot actual) {
        String name = quote(shortName(column.name()));
        String qualified = qualified(schema, table);
        long rows = rowsOf(actual, table);
        long bytes = bytesOf(actual, table);

        ChangeStep.Builder step = new ChangeStep.Builder(ChangeStep.ALTER_COLUMN, column.key(),
                "Change column " + column.name())
                .cost(rows, bytes)
                .classification(StepClassifier.INSTANT);

        if (!want.type().equalsIgnoreCase(have.type())) {
            if (partitioned(actual, table)) {
                /*
                 * Postgres refuses to alter an inherited column, and refuses to re-attach a
                 * detached partition with a different type.
                 */
                step.warn("This table is partitioned, so the type change cannot be done one"
                        + " partition at a time - Postgres refuses to alter an inherited column,"
                        + " and a detached partition with a different type cannot be attached"
                        + " again. The single statement recurses to every partition and holds"
                        + " them all for the whole rewrite.");
                step.warn("The route that avoids that is a migration rather than a step: build a"
                        + " second partitioned table with the wanted type, copy partition by"
                        + " partition while the first keeps serving, and swap the two names"
                        + " under a brief lock.");
            }
            step.sql("ALTER TABLE " + qualified + " ALTER COLUMN " + name + " TYPE "
                    + want.type() + " USING " + name + "::" + want.type());
            if (StepClassifier.rewritesOnTypeChange(have.type(), want.type())) {
                step.classification(StepClassifier.REWRITE)
                        .warn("Changing " + have.type() + " to " + want.type()
                                + " rewrites every row and holds an exclusive lock while it"
                                + " does. Reads and writes on this table wait for the whole"
                                + " duration.");
                if (bytes >= StepClassifier.HOURS_LONG_BYTES) {
                    /*
                     * Offered rather than refused at this size, but labelled with the batched
                     * alternative.
                     */
                    step.warn("At " + StepClassifier.bytes(bytes) + " this is not a deployment"
                            + " step. The usual way to change a column this size without taking"
                            + " the table down is to add a new column, fill it in batches while"
                            + " the table keeps serving, and swap the two under a brief lock."
                            + " That is a piece of work with its own plan - this screen does not"
                            + " build it, and running the single ALTER instead means the table"
                            + " is unavailable for the whole rewrite.");
                }
            }
            if (narrowing(have.type(), want.type())) {
                step.warn("This is a narrowing. Any value that does not fit aborts the whole"
                        + " statement after the work has been done - check the data first.");
            }
        }
        if (want.notNull() != have.notNull()) {
            if (want.notNull()) {
                /*
                 * SET NOT NULL scans under an ACCESS EXCLUSIVE lock; a validated NOT VALID check
                 * lets it skip that scan (Postgres 12+).
                 */
                String check = "chk_" + shortName(column.name()).toLowerCase(Locale.ROOT)
                        + "_not_null";
                step.sql("ALTER TABLE " + qualified + " ADD CONSTRAINT " + check
                        + " CHECK (" + name + " IS NOT NULL) NOT VALID")
                        .sql("ALTER TABLE " + qualified + " VALIDATE CONSTRAINT " + check)
                        .sql("ALTER TABLE " + qualified + " ALTER COLUMN " + name + " SET NOT NULL")
                        .sql("ALTER TABLE " + qualified + " DROP CONSTRAINT " + check)
                        .warn("Made NOT NULL through a validated check rather than a plain SET"
                                + " NOT NULL, so the scan of " + rows + " rows does not block"
                                + " writes. A row that is null aborts the validation, and"
                                + " nothing is changed.");
                if (StepClassifier.INSTANT.equals(step.classification())) {
                    step.classification(StepClassifier.SCAN);
                }
            } else {
                step.sql("ALTER TABLE " + qualified + " ALTER COLUMN " + name + " DROP NOT NULL");
            }
        }
        if (!java.util.Objects.equals(want.defaultValue(), have.defaultValue())) {
            step.sql(want.defaultValue() == null
                    ? "ALTER TABLE " + qualified + " ALTER COLUMN " + name + " DROP DEFAULT"
                    : "ALTER TABLE " + qualified + " ALTER COLUMN " + name + " SET DEFAULT "
                            + want.defaultValue());
            step.warn("A changed default applies to rows inserted from now on. Rows already"
                    + " there keep the value they were given.");
        }
        if (want.identity() != have.identity() || want.generated() != have.generated()) {
            step.warn("This column's identity or generation differs, and that is not an ALTER"
                    + " TYPE. It is left out of the plan - changing it means adding a new"
                    + " column, filling it and swapping the two.");
        }
        return step;
    }

    /**
     * A column definition taken apart far enough to change one piece of it. Parses only the format
     * the fingerprint writes.
     */
    record Column(String type, boolean notNull, String defaultValue, boolean identity,
                  boolean generated) {

        static Column of(SchemaObject column) {
            String text = column.definition();
            boolean identity = text.contains(" IDENTITY");
            boolean generated = text.contains(" GENERATED");
            String work = text.replace(" IDENTITY", "").replace(" GENERATED", "");
            String defaultValue = null;
            int at = work.indexOf(" DEFAULT ");
            if (at >= 0) {
                defaultValue = work.substring(at + " DEFAULT ".length()).trim();
                work = work.substring(0, at);
            }
            boolean notNull = work.endsWith(" NOT NULL");
            String type = work.replaceAll("\\s+NOT NULL$", "").replaceAll("\\s+NULL$", "").trim();
            return new Column(type, notNull, defaultValue, identity, generated);
        }

        String sql() {
            return type + (notNull ? " NOT NULL" : "")
                    + (defaultValue == null ? "" : " DEFAULT " + defaultValue)
                    + (identity ? " GENERATED BY DEFAULT AS IDENTITY" : "");
        }
    }
}
