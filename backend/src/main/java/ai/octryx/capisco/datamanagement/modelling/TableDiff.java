package ai.octryx.capisco.datamanagement.modelling;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static ai.octryx.capisco.datamanagement.modelling.SchemaDiffMetadata.*;

/** Plans tables and their partitions, including the partitions a policy asks for. */
final class TableDiff {

    private TableDiff() {
    }

    static void tables(Map<String, SchemaObject> wanted, Map<String, SchemaObject> live,
                               String schema, List<ChangeStep.Builder> steps,
                               Map<String, SchemaObject> newTables) {
        for (SchemaObject table : of(wanted, SchemaObject.TABLE)) {
            SchemaObject existing = live.get(table.key());
            if (existing == null) {
                newTables.put(table.name(), table);
                steps.add(createTable(table, wanted, schema));
                continue;
            }
            boolean wantPartitioned = Boolean.TRUE.equals(table.facts().get("partitioned"));
            boolean isPartitioned = Boolean.TRUE.equals(existing.facts().get("partitioned"));
            if (wantPartitioned == isPartitioned
                    && String.valueOf(table.facts().get("partitionKey"))
                            .equals(String.valueOf(existing.facts().get("partitionKey")))) {
                continue;
            }
            /* Nothing in an ALTER partitions a populated table or changes its partition key. */
            long rows = asLong(existing.facts().get("approxRows"));
            steps.add(new ChangeStep.Builder(ChangeStep.REFUSED, table.key(),
                    "Repartitioning " + table.name() + " is not a step in a plan")
                    .classification(StepClassifier.NOT_IN_PLACE)
                    .cost(rows, asLong(existing.facts().get("bytes")))
                    .warn("The model wants " + (wantPartitioned
                            ? "PARTITIONED BY " + table.facts().get("partitionKey")
                            : "an ordinary table") + "; this database has "
                            + (isPartitioned
                            ? "PARTITIONED BY " + existing.facts().get("partitionKey")
                            : "an ordinary table") + ".")
                    .warn("Doing it means building the partitioned twin, copying "
                            + StepClassifier.bytes(asLong(existing.facts().get("bytes")))
                            + " in batches while keeping up with writes, swapping under a short"
                            + " lock and dropping the old table. That is a migration with its own"
                            + " plan and its own rollback, not a step this screen can run.")
                    .warn("A new table can be partitioned from the start, and a partitioned"
                            + " table can gain partitions. Those are both planned normally."));
        }
    }

    static ChangeStep.Builder createTable(SchemaObject table,
                                                  Map<String, SchemaObject> wanted,
                                                  String schema) {
        List<String> columns = new ArrayList<>();
        for (SchemaObject column : of(wanted, SchemaObject.COLUMN)) {
            if (!table.name().equals(String.valueOf(column.facts().get("table")))) {
                continue;
            }
            columns.add("    " + quote(shortName(column.name())) + " " + ColumnDiff.Column.of(column).sql());
        }
        boolean partitioned = Boolean.TRUE.equals(table.facts().get("partitioned"));
        String sql = "CREATE TABLE " + qualified(schema, table.name()) + " (\n"
                + String.join(",\n", columns) + "\n)"
                + (partitioned ? " PARTITION BY " + table.facts().get("partitionKey") : "");

        ChangeStep.Builder step = new ChangeStep.Builder(ChangeStep.CREATE_TABLE, table.key(),
                "Create " + (partitioned ? "partitioned table " : "table ") + table.name())
                .sql(sql)
                .classification(StepClassifier.INSTANT)
                .cost(0, 0);
        if (partitioned) {
            step.warn("A partitioned table holds no rows itself. Until a partition exists that"
                    + " covers them, inserts outside every partition's bounds are rejected.");
        }
        return step;
    }

    static void partitions(Map<String, SchemaObject> wanted,
                                   Map<String, SchemaObject> live, String schema,
                                   List<ChangeStep.Builder> steps) {
        policyPartitions(wanted, live, schema, steps);
        for (SchemaObject partition : of(wanted, SchemaObject.PARTITION)) {
            if (live.containsKey(partition.key())) {
                continue;
            }
            String leaf = partition.name().substring(partition.name().indexOf('/') + 1);
            String parent = String.valueOf(partition.facts().get("parent"));
            String bound = partition.definition()
                    .replaceFirst("(?i)^PARTITION OF \\S+\\s*", "");
            steps.add(new ChangeStep.Builder(ChangeStep.CREATE_PARTITION, partition.key(),
                    "Add partition " + leaf + " to " + parent)
                    .sql("CREATE TABLE " + qualified(schema, leaf) + " PARTITION OF "
                            + qualified(schema, parent) + " " + bound)
                    .classification(StepClassifier.INSTANT)
                    .cost(0, 0));
        }
    }

    /**
     * The partitions a policy says should exist by now. Derived from the policy and today's date
     * rather than modelled one by one.
     */
    static void policyPartitions(Map<String, SchemaObject> wanted,
                                         Map<String, SchemaObject> live, String schema,
                                         List<ChangeStep.Builder> steps) {
        for (SchemaObject table : of(wanted, SchemaObject.TABLE)) {
            PartitionPolicy policy;
            try {
                policy = PartitionPolicy.of(table);
            } catch (IllegalArgumentException e) {
                steps.add(new ChangeStep.Builder(ChangeStep.REFUSED, table.key(),
                        "The partition policy on " + table.name() + " cannot be read")
                        .classification(StepClassifier.NOT_IN_PLACE)
                        .warn(e.getMessage()));
                continue;
            }
            if (policy == null) {
                continue;
            }
            if (!Boolean.TRUE.equals(table.facts().get("partitioned"))) {
                steps.add(new ChangeStep.Builder(ChangeStep.REFUSED, table.key(),
                        table.name() + " has a partition policy but is not partitioned")
                        .classification(StepClassifier.NOT_IN_PLACE)
                        .warn("A policy maintains the partitions of a partitioned table. Making"
                                + " an existing table partitioned is a migration in its own"
                                + " right - see the refusal above about repartitioning."));
                continue;
            }
            for (PartitionPolicy.Slot slot : policy.expected(table.name(), LocalDate.now())) {
                String key = SchemaObject.PARTITION + ":"
                        + (table.name() + "/" + slot.name()).toLowerCase(Locale.ROOT);
                if (live.containsKey(key)) {
                    continue;
                }
                steps.add(new ChangeStep.Builder(ChangeStep.CREATE_PARTITION, key,
                        "Add partition " + slot.name() + " to " + table.name()
                                + " (policy: every " + policy.every().toLowerCase(Locale.ROOT)
                                + ", " + policy.ahead() + " ahead)")
                        .sql("CREATE TABLE " + qualified(schema, slot.name()) + " PARTITION OF "
                                + qualified(schema, table.name()) + " " + slot.bound())
                        .classification(StepClassifier.INSTANT)
                        .cost(0, 0));
            }
        }
    }

    /**
     * Partitions past their retention, planned only with removals switched on and detached by
     * default.
     */
    static void retiredPartitions(Map<String, SchemaObject> wanted,
                                          Map<String, SchemaObject> live, String schema,
                                          List<ChangeStep.Builder> steps,
                                          SchemaFingerprint.Snapshot actual) {
        for (SchemaObject table : of(wanted, SchemaObject.TABLE)) {
            PartitionPolicy policy;
            try {
                policy = PartitionPolicy.of(table);
            } catch (IllegalArgumentException e) {
                continue;
            }
            if (policy == null || policy.retain() == null) {
                continue;
            }
            List<String> leaves = leavesOf(actual, table.name());
            for (String leaf : policy.pastRetention(table.name(), leaves, LocalDate.now())) {
                SchemaObject object = live.get(SchemaObject.PARTITION + ":"
                        + (table.name() + "/" + leaf).toLowerCase(Locale.ROOT));
                long rows = object == null ? -1 : asLong(object.facts().get("approxRows"));
                long bytes = object == null ? -1 : asLong(object.facts().get("bytes"));
                boolean drop = PartitionPolicy.DROP.equals(policy.action());

                ChangeStep.Builder step = new ChangeStep.Builder(
                        drop ? ChangeStep.DROP_TABLE : ChangeStep.DETACH_PARTITION,
                        SchemaObject.PARTITION + ":" + table.name() + "/" + leaf,
                        (drop ? "Drop partition " : "Detach partition ") + leaf
                                + " (past " + policy.retain() + " "
                                + policy.every().toLowerCase(Locale.ROOT) + "s)")
                        .cost(rows, bytes)
                        .destructive(leaf);
                if (drop) {
                    step.sql("DROP TABLE " + qualified(schema, leaf))
                            .classification(StepClassifier.IRREVERSIBLE)
                            .warn("Every row in this partition is destroyed. Detaching instead"
                                    + " leaves the same rows in a table of their own, out of the"
                                    + " parent and out of every query against it.");
                } else {
                    step.sql("ALTER TABLE " + qualified(schema, table.name())
                                    + " DETACH PARTITION " + qualified(schema, leaf))
                            .classification(StepClassifier.INSTANT)
                            .warn("The rows are not deleted. The partition becomes a table of"
                                    + " its own that queries against " + table.name()
                                    + " no longer see - archive it, or attach it again.");
                }
                steps.add(step);
            }
        }
    }
}
