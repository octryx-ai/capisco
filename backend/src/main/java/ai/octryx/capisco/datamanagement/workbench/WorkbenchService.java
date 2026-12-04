package ai.octryx.capisco.datamanagement.workbench;

import ai.octryx.capisco.datamanagement.advisor.PlanEngine;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

/**
 * Running reading SQL against a registered data source, behind the same barrier the tiles use
 * ({@link DatasetQueryService#validateQuery}).
 */
@Service
public class WorkbenchService {
    private final DirectQueryService queries;
    private final DataSourceRepository dataSources;
    private final DatasetQueryService validator;

    @PersistenceContext
    private EntityManager entityManager;

    /** A limit the console cannot exceed, whatever is typed into the box. */
    private static final int CEILING = 5000;

    public WorkbenchService(DirectQueryService queries, DataSourceRepository dataSources,
                            DatasetQueryService validator) {
        this.queries = queries;
        this.dataSources = dataSources;
        this.validator = validator;
    }

    /**
     * Runs a reading statement and hands back rows with their columns in order. The row limit is
     * capped, and the cap is reported rather than applied quietly.
     */
    public Map<String, Object> run(long dataSourceId, String sql, Integer limit) {
        DataSource source = require(dataSourceId);
        DatasetQueryService.StatementKind kind = validator.validateQuery(sql);

        int wanted = limit == null || limit <= 0 ? 200 : Math.min(limit, CEILING);
        String statement = kind == DatasetQueryService.StatementKind.READ
                ? wrap(sql, wanted) : sql;

        long began = System.currentTimeMillis();
        List<Map<String, Object>> rows = queries.read(source, statement);
        long took = System.currentTimeMillis() - began;

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dataSource", source.getName());
        out.put("kind", kind.name());
        out.put("columns", columnsOf(rows));
        out.put("rows", rows);
        out.put("rowCount", rows.size());
        out.put("tookMs", took);
        out.put("statement", statement);
        out.put("truncated", rows.size() >= wanted);
        out.put("message", message(kind, rows.size(), wanted, took));
        return out;
    }

    /** Keeps a statement as a dataset. The step that turns a console into part of the platform. */
    @Transactional
    public Map<String, Object> saveAsDataset(long dataSourceId, String name, String description,
                                             String sql) {
        DataSource source = require(dataSourceId);
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("A dataset needs a name - it is how pages and"
                    + " queries refer to it.");
        }
        validator.validateQuery(sql);

        String trimmed = sql.trim().replaceAll(";\\s*$", "");
        Number existing = (Number) entityManager.createNativeQuery(
                "SELECT count(*) FROM datasets WHERE name = :name")
                .setParameter("name", name.trim()).getSingleResult();
        if (existing.intValue() > 0) {
            throw new IllegalStateException("There is already a dataset called '" + name.trim()
                    + "'. Dataset names are how everything else refers to them, so they have to"
                    + " be unique - pick another, or change the existing one.");
        }

        Object id = entityManager.createNativeQuery("""
            INSERT INTO datasets (name, description, type, query, datasource_id, created_at,
                    updated_at)
            VALUES (:name, :description, 'VIRTUAL', :query, :ds, now(), now())
            RETURNING id
            """)
            .setParameter("name", name.trim())
            .setParameter("description", description == null || description.isBlank()
                    ? "Worked out in the dataset workbench" : description.trim())
            .setParameter("query", trimmed)
            .setParameter("ds", dataSourceId)
            .getSingleResult();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dataset", ((Number) id).longValue());
        out.put("name", name.trim());
        out.put("dataSource", source.getName());
        out.put("message", "Saved as a dataset. Its columns are read from the statement the"
                + " first time it runs - open it in Datasets to give them labels, and it can be"
                + " put on a page from there.");
        return out;
    }

    /** The plan for a statement, without running it. */
    public Map<String, Object> explain(long dataSourceId, String sql, boolean analyse) {
        DataSource source = require(dataSourceId);
        // The engine's own EXPLAIN: the Postgres option list is a syntax error on ClickHouse.
        PlanEngine engine = PlanEngine.of(source);
        String prefixed = engine.planStatement(sql, analyse, source.getName());
        validator.validateQuery(prefixed);

        long began = System.currentTimeMillis();
        List<Map<String, Object>> rows = queries.read(source, prefixed);
        long took = System.currentTimeMillis() - began;

        List<String> plan = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            // ClickHouse answers one row per line, Trino one row holding the whole text.
            row.values().stream().findFirst().ifPresent(
                    text -> plan.addAll(List.of(String.valueOf(text).split("\\R"))));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dataSource", source.getName());
        out.put("engine", engine.label());
        out.put("measurable", engine.measurable());
        out.put("analysed", analyse);
        out.put("plan", plan);
        out.put("tookMs", took);
        out.put("message", engine == PlanEngine.CLICKHOUSE
                ? "ClickHouse plan (EXPLAIN PLAN indexes = 1): which parts and granules of each"
                        + " table are read. ClickHouse has no measured plan."
                : analyse
                ? "Measured, not estimated - the statement really ran to produce these numbers."
                : "The planner's estimates. Ask for the measured version when the estimate and"
                        + " the reality disagree.");
        return out;
    }

    /**
     * Which engine a source is, as far as plans go - so the workbench can offer
     * "Plan, measured" only where a measured plan exists instead of letting the
     * button fail on ClickHouse.
     */
    public Map<String, Object> engine(long dataSourceId) {
        DataSource source = require(dataSourceId);
        PlanEngine engine = PlanEngine.of(source);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dataSource", source.getName());
        out.put("engine", engine.label());
        out.put("plannable", engine.plannable());
        out.put("measurable", engine.measurable());
        return out;
    }

    /**
     * What is in a schema, for somebody who does not know yet what to select
     * from.
     *
     * <p>A console whose first act is to make you remember a table name is a
     * console people stop opening.
     */
    public List<Map<String, Object>> tables(long dataSourceId, String schema) {
        DataSource source = require(dataSourceId);
        Dialect dialect = Dialect.of(source);
        String target = schema != null && !schema.isBlank() ? schema : dialect.defaultSchema(source);
        if (dialect == Dialect.CLICKHOUSE) {
            // ClickHouse has databases, no schemas; system.tables knows the row count.
            return queries.query(source, """
                    SELECT t.name AS name,
                           multiIf(t.engine ILIKE '%View%', 'view', 'table') AS kind,
                           t.total_rows AS approx_rows,
                           ifNull(c.columns, 0) AS columns
                      FROM system.tables t
                      LEFT JOIN (SELECT table, count() AS columns FROM system.columns
                                  WHERE database = ? GROUP BY table) c ON c.table = t.name
                     WHERE t.database = ? AND NOT t.is_temporary
                     ORDER BY t.name
                    """, target, target);
        }
        if (dialect == Dialect.STANDARD) {
            return queries.query(source, """
                    SELECT table_name AS name, lower(table_type) AS kind,
                           CAST(NULL AS BIGINT) AS approx_rows, CAST(NULL AS BIGINT) AS columns
                      FROM information_schema.tables
                     WHERE table_schema = ?
                     ORDER BY table_name
                    """, target);
        }
        return queries.query(source, """
                SELECT c.relname AS name,
                       CASE c.relkind WHEN 'p' THEN 'partitioned table'
                                      WHEN 'v' THEN 'view'
                                      WHEN 'm' THEN 'materialised view'
                                      ELSE 'table' END              AS kind,
                       CASE WHEN c.relkind = 'p' THEN
                                (SELECT coalesce(sum(leaf.reltuples), 0)::bigint
                                   FROM pg_partition_tree(c.oid) t
                                   JOIN pg_class leaf ON leaf.oid = t.relid
                                  WHERE leaf.relkind <> 'p' AND leaf.reltuples > 0)
                            ELSE greatest(c.reltuples, 0)::bigint END AS approx_rows,
                       (SELECT count(*) FROM pg_attribute a
                         WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped)
                                                                     AS columns
                  FROM pg_class c
                  JOIN pg_namespace n ON n.oid = c.relnamespace
                 WHERE n.nspname = ? AND c.relkind IN ('r', 'p', 'v', 'm')
                   AND NOT c.relispartition
                 ORDER BY c.relname
                """, target);
    }

    /** The columns of one table, so a select can be written without guessing. */
    public List<Map<String, Object>> columns(long dataSourceId, String schema, String table) {
        DataSource source = require(dataSourceId);
        Dialect dialect = Dialect.of(source);
        String target = schema != null && !schema.isBlank() ? schema : dialect.defaultSchema(source);
        if (dialect == Dialect.CLICKHOUSE) {
            return queries.query(source, """
                    SELECT name, type,
                           if(startsWith(type, 'Nullable'), 'YES', 'NO') AS nullable,
                           default_expression AS "default"
                      FROM system.columns
                     WHERE database = ? AND table = ?
                     ORDER BY position
                    """, target, table);
        }
        return queries.query(source, """
                SELECT column_name AS name, data_type AS type, is_nullable AS nullable,
                       column_default AS "default"
                  FROM information_schema.columns
                 WHERE table_schema = ? AND table_name = ?
                 ORDER BY ordinal_position
                """, target, table);
    }

    /** Adds a row limit unless the statement already has one. */
    private static String wrap(String sql, int limit) {
        String trimmed = sql.trim().replaceAll(";\\s*$", "");
        if (trimmed.toUpperCase(java.util.Locale.ROOT).matches("(?s).*\\bLIMIT\\s+\\d+\\s*$")) {
            return trimmed;
        }
        return trimmed + "\nLIMIT " + limit;
    }

    /** Column order from the rows, since the driver hands back ordered maps. */
    private static List<String> columnsOf(List<Map<String, Object>> rows) {
        LinkedHashSet<String> names = new LinkedHashSet<>();
        for (Map<String, Object> row : rows) {
            names.addAll(row.keySet());
        }
        return new ArrayList<>(names);
    }

    private static String message(DatasetQueryService.StatementKind kind, int rows, int wanted,
                                  long took) {
        if (kind == DatasetQueryService.StatementKind.EXPLAIN) {
            return "A plan, not rows. Nothing was executed unless ANALYZE was asked for.";
        }
        if (rows >= wanted) {
            return rows + " rows in " + took + " ms - and that is the limit, so there are"
                    + " probably more. Raise it or narrow the query.";
        }
        return rows + " row" + (rows == 1 ? "" : "s") + " in " + took + " ms.";
    }

    private DataSource require(long id) {
        return dataSources.findById(id).orElseThrow(
                () -> new IllegalArgumentException("There is no data source " + id + "."));
    }

    /**
     * Which catalogue a source answers to. The rich queries above are
     * PostgreSQL's own (pg_class); ClickHouse has system.tables, and everything
     * else (Trino, ...) the standard information_schema.
     */
    enum Dialect {
        POSTGRES, CLICKHOUSE, STANDARD;

        static Dialect of(DataSource source) {
            String driver = source.getDriverClass() == null ? ""
                    : source.getDriverClass().toLowerCase(java.util.Locale.ROOT);
            if (driver.contains("clickhouse")) return CLICKHOUSE;
            if (driver.contains("postgres") || driver.isEmpty()) return POSTGRES;
            return STANDARD;
        }

        /** Where to look when nobody said: ClickHouse's database, otherwise the schema. */
        String defaultSchema(DataSource source) {
            if (this == CLICKHOUSE) {
                return source.getDatabase() == null || source.getDatabase().isBlank()
                        ? "default" : source.getDatabase();
            }
            return source.getSchema() == null || source.getSchema().isBlank() ? "public" : source.getSchema();
        }
    }
}
