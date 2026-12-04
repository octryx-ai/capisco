package ai.octryx.capisco.datamanagement.advisor;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * "Why is this slow, and what would I do about it?" Asked from the query monitor about a statement
 * that already ran, or from anywhere with a statement in hand.
 */
@RestController
@RequestMapping("/api/query-advisor")
@PreAuthorize("hasRole('ADMIN')")
public class AdvisorController {

    private final QueryPlanAdvisor advisor;
    private final DataSourceRepository dataSources;
    private final ai.octryx.capisco.datamanagement.modelling.SchemaModelService
            models;

    @PersistenceContext
    private EntityManager entityManager;

    public AdvisorController(QueryPlanAdvisor advisor, DataSourceRepository dataSources,
                             ai.octryx.capisco.datamanagement.modelling
                                     .SchemaModelService models) {
        this.advisor = advisor;
        this.dataSources = dataSources;
        this.models = models;
    }

    /**
     * A statement in hand.
     *
     * @param analyse run it to get measured numbers; off by default, because re-running the slow query loads a system
     *        that is already struggling with it
     */
    @PostMapping("/{dataSourceId}")
    public Map<String, Object> advise(@PathVariable("dataSourceId") long dataSourceId,
                                      @RequestParam(name = "analyse", defaultValue = "false")
                                      boolean analyse,
                                      @RequestBody Statement statement) {
        return withModels(advisor.advise(require(dataSourceId), statement.sql(), analyse,
                statement.origin()), dataSourceId);
    }

    /**
     * The models an index recommendation could be taken into. Carried with the advice so that
     * "accept this recommendation" is one step rather than a hunt.
     */
    private Map<String, Object> withModels(Map<String, Object> advice, long dataSourceId) {
        List<Map<String, Object>> candidates = models.list(dataSourceId);
        Map<String, Object> out = new LinkedHashMap<>(advice);
        out.put("models", candidates);
        // Schema models and their index recommendations are PostgreSQL's; elsewhere the note
        // would point at a step that does not exist.
        if (candidates.isEmpty() && "PostgreSQL".equals(advice.get("engine"))) {
            out.put("modelsNote", "There is no schema model for this data source yet, so an"
                    + " index recommendation has nowhere to go. Adopt the schema in Schema"
                    + " modelling first - it reads what is there, and takes a moment.");
        }
        return out;
    }

    public record Statement(String sql, String origin) {
    }

    /**
     * A statement the monitor already logged. Taken from the log rather than retyped, and this is
     * not convenience: a query typed again by hand is no longer the query that was slow.
     */
    @PostMapping("/log/{queryLogId}")
    @SuppressWarnings("unchecked")
    public Map<String, Object> adviseLogged(@PathVariable("queryLogId") long queryLogId,
                                            @RequestParam(name = "analyse", defaultValue = "false")
                                            boolean analyse) {
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT datasource_id, query, execution_time, origin, origin_detail, row_count
              FROM query_logs WHERE id = :id
            """).setParameter("id", queryLogId).getResultList();
        if (rows.isEmpty()) {
            throw new IllegalArgumentException("There is no logged query " + queryLogId + ".");
        }
        Object[] row = rows.get(0);
        long dataSourceId = ((Number) row[0]).longValue();
        String sql = String.valueOf(row[1]);
        String origin = row[4] != null ? String.valueOf(row[4])
                : row[3] != null ? String.valueOf(row[3]) : null;

        if (sql.contains("?")) {
            /*
             * A logged statement still carrying placeholders cannot be planned:
             * EXPLAIN needs values, and the plan depends on them - a condition
             * matching one row and one matching a million produce different
             * plans. Guessing values would produce a plan for a query nobody
             * ran.
             */
            throw new IllegalStateException("This statement was logged with its values still as"
                    + " placeholders, so it cannot be planned as it stands. The plan depends on"
                    + " the values - a condition matching one row and one matching a million are"
                    + " different queries to the planner. Paste it with real values into the"
                    + " workbench and ask there.");
        }

        Map<String, Object> out = new LinkedHashMap<>(
                withModels(advisor.advise(require(dataSourceId), sql, analyse, origin),
                        dataSourceId));
        out.put("queryLog", queryLogId);
        out.put("loggedMs", row[2]);
        out.put("origin", origin);
        out.put("rowCount", row[5]);
        out.put("statement", sql);
        return out;
    }

    private DataSource require(long id) {
        return dataSources.findById(id).orElseThrow(
                () -> new IllegalArgumentException("There is no data source " + id + "."));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> badRequest(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("message", String.valueOf(e.getMessage())));
    }

    /**
     * The database's own words, unwrapped.
     *
     * <p>On this screen the database's complaint is the useful answer -
     * "relation does not exist", "syntax error at or near" - and wrapping it in
     * something generic is what sends somebody to the logs.
     */
    @ExceptionHandler(RuntimeException.class)
    public ResponseEntity<Map<String, Object>> failed(RuntimeException e) {
        Throwable cause = e;
        while (cause.getCause() != null && cause.getCause() != cause) {
            cause = cause.getCause();
        }
        return ResponseEntity.badRequest().body(Map.of("message",
                cause.getMessage() == null ? e.toString() : cause.getMessage()));
    }
}
