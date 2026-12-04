package ai.octryx.capisco.datamanagement.modelling;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

import static ai.octryx.capisco.datamanagement.modelling.SchemaDiffMetadata.*;

/**
 * Plans the steps that bring an environment to the model, never the other way round. Removals are
 * opt-in, and changes that cannot happen in place come out refused rather than planned.
 */
public final class SchemaDiff {

    private SchemaDiff() {
    }

    /**
     * @param includeDrops whether objects the model does not have should be planned away (default
     * false)
     */
    public static Result compute(SchemaModelService.Model model,
                                 SchemaFingerprint.Snapshot actual,
                                 String schema, boolean includeDrops) {
        Map<String, SchemaObject> wanted = model.byKey();
        Map<String, SchemaObject> live = actual.byKey();
        String target = schema == null || schema.isBlank() ? actual.schema() : schema;

        List<ChangeStep.Builder> steps = new ArrayList<>();
        List<String> notes = new ArrayList<>();

        // Tables created here in this plan: their columns and keys come with the
        // CREATE, and adding them again as separate steps would fail.
        Map<String, SchemaObject> newTables = new LinkedHashMap<>();

        TypeDiff.types(wanted, live, target, steps);
        TypeDiff.sequences(wanted, live, target, steps);
        TableDiff.tables(wanted, live, target, steps, newTables);
        TableDiff.partitions(wanted, live, target, steps);
        ColumnDiff.columns(wanted, live, target, steps, newTables, actual);
        TypeDiff.sequenceOwnership(wanted, live, target, steps);
        TypeDiff.functions(wanted, live, steps);
        KeyDiff.constraints(wanted, live, target, steps, newTables, actual);
        KeyDiff.indexes(wanted, live, target, steps, newTables, actual);
        TypeDiff.triggers(wanted, live, steps);

        if (includeDrops) {
            TableDiff.retiredPartitions(wanted, live, target, steps, actual);
            DropDiff.drops(wanted, live, target, steps, actual);
        } else {
            // Counted the way the drift report counts, so the two never contradict each other.
            long unclaimed = live.values().stream()
                    .filter(o -> !wanted.containsKey(o.key()))
                    .filter(o -> !belongsToAPartition(o, live))
                    .filter(o -> !claimedByAPolicy(o, wanted))
                    .count();
            if (unclaimed > 0) {
                notes.add(unclaimed + (unclaimed == 1 ? " object exists" : " objects exist")
                        + " here that the model does not have."
                        + (unclaimed == 1 ? " It is" : " They are") + " left alone."
                        + " Look at them in the drift report and either adopt them into the"
                        + " model or record why they are allowed to be there.");
            }
        }

        List<ChangeStep> ordered = new ArrayList<>();
        for (int i = 0; i < steps.size(); i++) {
            ordered.add(steps.get(i).at(i + 1));
        }
        // The plan names the search_path it is written for, and the executor sets it.
        return new Result(model.name(), actual.dataSource(), target,
                actual.fingerprint(), ordered, notes);
    }

    /**
     * @param fingerprint the state this plan was computed against, checked again before applying
     */
    public record Result(String model, String dataSource, String schema, String fingerprint,
                         List<ChangeStep> steps, List<String> notes) {

        /** The search path these statements are written for. */
        public String searchPath() {
            return schema + ", pg_catalog";
        }

        public boolean empty() {
            return steps.isEmpty();
        }

        /** The plan in one sentence, worst class first. */
        public String reading() {
            if (steps.isEmpty()) {
                return "Nothing to do - " + dataSource + " / " + schema
                        + " already matches the model.";
            }
            Map<String, Integer> byClass = new TreeMap<>(
                    Comparator.comparingInt(StepClassifier::severity));
            for (ChangeStep step : steps) {
                byClass.merge(step.classification(), 1, Integer::sum);
            }
            List<String> parts = new ArrayList<>();
            byClass.forEach((name, count) -> parts.add(count + " " + name.toLowerCase(Locale.ROOT)
                    .replace('_', ' ')));
            return steps.size() + " step" + (steps.size() == 1 ? "" : "s") + ": "
                    + String.join(", ", parts) + ".";
        }

        public Map<String, Object> asMap() {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("model", model);
            out.put("dataSource", dataSource);
            out.put("schema", schema);
            out.put("fingerprint", fingerprint);
            out.put("searchPath", searchPath());
            out.put("steps", steps.stream().map(ChangeStep::asMap).toList());
            out.put("stepCount", steps.size());
            out.put("destructive", steps.stream().anyMatch(ChangeStep::destructive));
            out.put("refused", steps.stream()
                    .filter(s -> ChangeStep.REFUSED.equals(s.action())).map(ChangeStep::asMap)
                    .toList());
            out.put("notes", notes);
            out.put("message", reading());
            return out;
        }
    }
}
