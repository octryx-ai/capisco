package ai.octryx.capisco.datamanagement.advisor;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * One thing that could be done about a slow query. An INDEX changes the schema (via a model and
 * plan), a QUERY changes the statement where it was written.
 */
public record Advice(String kind, String confidence, String title, String node, String finding,
                     String why, String action, String statement, String where,
                     Map<String, Object> evidence) {

    public static final String INDEX = "INDEX";
    public static final String QUERY = "QUERY";
    public static final String STATISTICS = "STATISTICS";

    /**
     * The plan says so outright - a sort that spilled to disk, a scan that threw
     * away a million rows. Not a guess about intent.
     */
    public static final String CERTAIN = "CERTAIN";
    /**
     * The shape is a known cause and the numbers fit, but whether it is worth
     * acting on depends on things the plan does not show - how often the query
     * runs, what else uses the table, whether the filter is typical.
     */
    public static final String LIKELY = "LIKELY";
    /**
     * Worth a look. Reported because the alternative to a soft signal is
     * silence, and silence on a query somebody is already staring at is worse.
     */
    public static final String WORTH_A_LOOK = "WORTH_A_LOOK";

    public Map<String, Object> asMap() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("kind", kind);
        out.put("confidence", confidence);
        out.put("title", title);
        out.put("node", node);
        out.put("finding", finding);
        out.put("why", why);
        out.put("action", action);
        out.put("statement", statement);
        out.put("where", where);
        out.put("evidence", evidence);
        return out;
    }

    /** Worst first, so the list reads as a priority rather than as a plan order. */
    public static int rank(Advice advice) {
        int byConfidence = switch (advice.confidence()) {
            case CERTAIN -> 0;
            case LIKELY -> 1;
            default -> 2;
        };
        // An index is offered before a rewrite at equal confidence, because it
        // is the change that does not need the query's author to be available.
        return byConfidence * 10 + (INDEX.equals(advice.kind()) ? 0 : 1);
    }

    /** The headline: what this query needs, in one sentence. */
    public static String reading(List<Advice> advice, long tookMs) {
        if (advice.isEmpty()) {
            return "Nothing stands out in this plan. If it is still too slow, the cost is in"
                    + " how much it legitimately reads - narrowing what is asked for is the"
                    + " remaining lever.";
        }
        long indexes = advice.stream().filter(a -> INDEX.equals(a.kind())).count();
        long queries = advice.stream().filter(a -> QUERY.equals(a.kind())).count();
        long stats = advice.stream().filter(a -> STATISTICS.equals(a.kind())).count();

        StringBuilder text = new StringBuilder();
        if (tookMs > 0) {
            text.append(tookMs).append(" ms. ");
        }
        List<String> parts = new java.util.ArrayList<>();
        if (indexes > 0) {
            parts.add(indexes + " index" + (indexes == 1 ? "" : "es") + " would help - that is a"
                    + " schema change, so it goes through a model and a plan");
        }
        if (queries > 0) {
            parts.add(queries + " thing" + (queries == 1 ? "" : "s") + " about the statement"
                    + " itself - that is fixed where the statement was written");
        }
        if (stats > 0) {
            parts.add(stats + " sign" + (stats == 1 ? "" : "s") + " that the planner is working"
                    + " from stale numbers");
        }
        return text + String.join("; ", parts) + ".";
    }
}
