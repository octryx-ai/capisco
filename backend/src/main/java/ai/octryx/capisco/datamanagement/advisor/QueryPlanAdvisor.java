package ai.octryx.capisco.datamanagement.advisor;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Reads a query plan and says what would make the query faster, using named known causes of slow queries. */
@Service
public class QueryPlanAdvisor {

    private final DirectQueryService queries;
    private final DatasetQueryService barrier;
    private final ObjectMapper mapper = new ObjectMapper();

    public QueryPlanAdvisor(DirectQueryService queries, DatasetQueryService barrier) {
        this.queries = queries;
        this.barrier = barrier;
    }

    /** {@code analyse} runs the statement for measured numbers; {@code origin} names where a rewrite would be made. */
    public Map<String, Object> advise(DataSource source, String sql, boolean analyse,
                                      String origin) {
        // The same barrier the tiles and the workbench use; EXPLAIN alone only plans.
        barrier.validateQuery(sql);

        PlanEngine engine = PlanEngine.of(source);
        if (engine != PlanEngine.POSTGRES) {
            return TextPlanAdvice.advise(queries, barrier, engine, source, sql, analyse, origin);
        }

        String prefix = analyse
                ? "EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON) "
                : "EXPLAIN (VERBOSE, FORMAT JSON) ";

        long began = System.currentTimeMillis();
        List<Map<String, Object>> rows = queries.query(source, prefix + sql.trim());
        long took = System.currentTimeMillis() - began;

        JsonNode plan = readPlan(rows);
        JsonNode root = plan.path("Plan");
        List<Advice> advice = new ArrayList<>();
        PostgresPlanRules.walk(root, advice, analyse, origin);

        long executionMs = plan.has("Execution Time")
                ? Math.round(plan.get("Execution Time").asDouble()) : (analyse ? took : 0);

        advice.sort(java.util.Comparator.comparingInt(Advice::rank));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dataSource", source.getName());
        out.put("engine", engine.label());
        out.put("measurable", true);
        out.put("analysed", analyse);
        out.put("planningMs", plan.has("Planning Time")
                ? Math.round(plan.get("Planning Time").asDouble()) : null);
        out.put("executionMs", executionMs == 0 ? null : executionMs);
        out.put("advice", advice.stream().map(Advice::asMap).toList());
        out.put("message", Advice.reading(advice, executionMs));
        if (!analyse) {
            out.put("note", "These are the planner's estimates. The checks that compare what it"
                    + " expected against what really happened - the ones that find stale"
                    + " statistics and bad join orders - need the measured run, which executes"
                    + " the query again.");
        }
        // Plain maps, not the JsonNode: a node from the other Jackson version serialises as bean properties.
        out.put("plan", mapper.convertValue(plan, Object.class));
        return out;
    }
    static List<String> columnsIn(String filter) {
        return PostgresPlanRules.columnsIn(filter);
    }

    private JsonNode readPlan(List<Map<String, Object>> rows) {
        if (rows.isEmpty()) {
            throw new IllegalStateException("The database returned no plan for that statement.");
        }
        Object value = rows.get(0).values().iterator().next();
        try {
            JsonNode parsed = mapper.readTree(String.valueOf(value));
            return parsed.isArray() && !parsed.isEmpty() ? parsed.get(0) : parsed;
        } catch (Exception e) {
            throw new IllegalStateException("The plan could not be read: " + e.getMessage(), e);
        }
    }
}
