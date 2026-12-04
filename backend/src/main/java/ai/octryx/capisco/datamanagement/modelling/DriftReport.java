package ai.octryx.capisco.datamanagement.modelling;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Compares two schemas object by object; matching objects are counted, differences are listed. */
public final class DriftReport {

    private DriftReport() {
    }

    public static final String MATCHING = "MATCHING";
    public static final String DIFFERENT = "DIFFERENT";
    public static final String MISSING = "MISSING";
    public static final String UNCLAIMED = "UNCLAIMED";

    /** @param verdict one of the four above @param here what the side being checked has, or null */
    public record Finding(String kind, String name, String verdict, String here, String there) {
    }

    public record Result(String leftName, String rightName, int matching,
                         List<Finding> findings, String reading) {

        public boolean same() {
            return findings.isEmpty();
        }
    }

    /**
     * Compares two snapshots; the same operation serves model-vs-environment and
     * environment-vs-environment.
     */
    public static Result compare(String leftName, Map<String, SchemaObject> left,
                                 String rightName, Map<String, SchemaObject> right,
                                 Set<String> acknowledged) {
        Set<String> ignore = acknowledged == null ? Set.of() : acknowledged;
        List<Finding> findings = new ArrayList<>();
        int matching = 0;
        Set<String> partitions = partitionNames(left, right);

        Set<String> keys = new LinkedHashSet<>(left.keySet());
        keys.addAll(right.keySet());
        for (String key : keys) {
            SchemaObject a = left.get(key);
            SchemaObject b = right.get(key);
            if (belongsToAPartition(a == null ? b : a, partitions)) {
                /*
                 * A partition's columns and keys are its parent's and are not reported, or one
                 * partition would yield many findings.
                 */
                continue;
            }
            if (a != null && b != null) {
                if (a.hash().equals(b.hash())) {
                    matching++;
                } else {
                    findings.add(new Finding(a.kind(), a.name(), DIFFERENT,
                            a.definition(), b.definition()));
                }
                continue;
            }
            if (a != null) {
                // On the left and not on the right: whatever is being checked is
                // behind, or somebody removed it there.
                findings.add(new Finding(a.kind(), a.name(), MISSING, a.definition(), null));
                continue;
            }
            if (ignore.contains(key)) {
                continue;
            }
            findings.add(new Finding(b.kind(), b.name(), UNCLAIMED, null, b.definition()));
        }
        findings.sort((x, y) -> {
            // Unclaimed first: it is the finding somebody has to decide about,
            // and the one that will otherwise never be read.
            int byVerdict = rank(x.verdict()) - rank(y.verdict());
            return byVerdict != 0 ? byVerdict : x.name().compareTo(y.name());
        });
        return new Result(leftName, rightName, matching, findings,
                reading(leftName, rightName, matching, findings));
    }

    private static int rank(String verdict) {
        return switch (verdict) {
            case UNCLAIMED -> 0;
            case DIFFERENT -> 1;
            case MISSING -> 2;
            default -> 3;
        };
    }

    /** A sentence, because a table of counts is not an answer to "are we the same?". */
    private static String reading(String leftName, String rightName, int matching,
                                  List<Finding> findings) {
        if (findings.isEmpty()) {
            return leftName + " and " + rightName + " agree on all " + matching + " objects.";
        }
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (Finding finding : findings) {
            counts.merge(finding.verdict(), 1, Integer::sum);
        }
        StringBuilder out = new StringBuilder();
        out.append(findings.size()).append(findings.size() == 1 ? " difference" : " differences")
           .append(" beside ").append(matching).append(" matching objects: ");
        List<String> parts = new ArrayList<>();
        if (counts.containsKey(UNCLAIMED)) {
            parts.add(counts.get(UNCLAIMED) + " that " + rightName + " has and nothing claims");
        }
        if (counts.containsKey(DIFFERENT)) {
            parts.add(counts.get(DIFFERENT) + " defined differently");
        }
        if (counts.containsKey(MISSING)) {
            parts.add(counts.get(MISSING) + " missing from " + rightName);
        }
        return out.append(String.join(", ", parts)).append('.').toString();
    }
    /** The leaf tables either side knows about. */
    private static Set<String> partitionNames(Map<String, SchemaObject> left,
                                              Map<String, SchemaObject> right) {
        Set<String> names = new LinkedHashSet<>();
        for (Map<String, SchemaObject> side : List.of(left, right)) {
            for (SchemaObject object : side.values()) {
                if (SchemaObject.PARTITION.equals(object.kind())) {
                    names.add(object.name().substring(object.name().indexOf('/') + 1)
                            .toLowerCase(java.util.Locale.ROOT));
                }
            }
        }
        return names;
    }

    private static boolean belongsToAPartition(SchemaObject object, Set<String> partitions) {
        if (object == null || SchemaObject.PARTITION.equals(object.kind())) {
            return false;
        }
        if (Boolean.TRUE.equals(object.facts().get("inherited"))
                || Boolean.TRUE.equals(object.facts().get("onPartition"))) {
            return true;
        }
        Object table = object.facts().get("table");
        return table != null
                && partitions.contains(String.valueOf(table).toLowerCase(java.util.Locale.ROOT));
    }


}
