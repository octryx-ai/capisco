package ai.octryx.capisco.datamanagement.advisor;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * ClickHouse and Trino: the engine's own EXPLAIN, read as text. The Postgres rules read Postgres plan
 * nodes, so applied here they would wrongly report that nothing stands out.
 */
final class TextPlanAdvice {

    private TextPlanAdvice() {
    }

    static Map<String, Object> advise(DirectQueryService queries, DatasetQueryService barrier, PlanEngine engine,
                                      DataSource source, String sql, boolean analyse, String origin) {
        String statement = engine.planStatement(sql, analyse, source.getName());
        barrier.validateQuery(statement);
        long began = System.currentTimeMillis();
        List<Map<String, Object>> rows = queries.query(source, statement);
        long took = System.currentTimeMillis() - began;
        List<String> lines = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            // ClickHouse answers one row per line, Trino one row holding the whole text.
            for (Object value : row.values()) {
                if (value != null) {
                    lines.addAll(List.of(String.valueOf(value).split("\\R")));
                }
            }
        }
        List<Advice> advice = engine == PlanEngine.CLICKHOUSE
                ? ClickHousePlanReader.advise(lines, origin) : List.of();
        List<Advice> sorted = new ArrayList<>(advice);
        sorted.sort(java.util.Comparator.comparingInt(Advice::rank));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dataSource", source.getName());
        out.put("engine", engine.label());
        out.put("measurable", engine.measurable());
        out.put("analysed", analyse);
        out.put("planningMs", null);
        out.put("executionMs", analyse ? took : null);
        out.put("advice", sorted.stream().map(Advice::asMap).toList());
        if (engine == PlanEngine.CLICKHOUSE) {
            out.put("message", ClickHousePlanReader.message(lines, sorted));
            out.put("note", "ClickHouse plan (EXPLAIN PLAN indexes = 1). It shows how much of"
                    + " each table is read; ClickHouse has no measured plan, so there are no"
                    + " timings here.");
        } else {
            out.put("message", (analyse
                    ? "Measured Trino plan - the statement ran to produce it."
                    : "Trino plan, estimated.")
                    + " There are no automatic recommendations for Trino yet - read the plan below.");
        }
        out.put("planText", lines);
        return out;
    }
}
