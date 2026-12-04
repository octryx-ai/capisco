# Data sources: SQL is engine-specific

A data source is PostgreSQL, ClickHouse or Trino (plus key-value stores such as
Redis, DynamoDB, Scylla). The three SQL engines do **not** speak the same SQL.
Code that builds or prefixes SQL for a data source must not assume PostgreSQL.

What differs, with examples that have already broken something:

| Topic | PostgreSQL | ClickHouse | Trino |
|---|---|---|---|
| Query plan | `EXPLAIN (ANALYZE, BUFFERS, VERBOSE[, FORMAT JSON]) …` | `EXPLAIN PLAN indexes = 1 …` - no measured plan, the Postgres option list is a syntax error | `EXPLAIN …` / `EXPLAIN ANALYZE …` |
| Catalogue | `pg_class`, `pg_namespace`, `information_schema` | `system.tables`, `system.columns`; databases, no schemas | `information_schema` per catalog |
| Identifier quoting | `"name"` | `` `name` `` or `"name"` | `"name"` |
| String literals | `''` doubles a quote | backslash escapes too | `''` doubles a quote |
| Functions | `date_trunc`, `percentile_cont`, `::type` casts | `toStartOfDay`, `quantile`, `toString`, no `::` in older versions | `date_trunc`, `approx_percentile`, `CAST` |

The engine is read from `DataSource.getDriverClass()`; an empty driver class is
an older PostgreSQL source.

## Use the shared helpers

Decide the engine through one of these instead of writing
`driverClass.contains("clickhouse")` and a PostgreSQL string next to it
(paths relative to `backend/src/main/java/ai/octryx/capisco/`):

| Helper | Path | Use it for |
|---|---|---|
| `PlanEngine` | `datamanagement/advisor/PlanEngine.java` | Any EXPLAIN: `PlanEngine.of(source).planStatement(sql, analyse, name)`, `measurable()`, `label()`. Used by the query monitor, the query plan advisor and the workbench. |
| `ClickHousePlanReader` | `datamanagement/advisor/ClickHousePlanReader.java` | Reading ClickHouse `EXPLAIN PLAN indexes = 1` text (granules read per table). |
| `ChartDialect` (+ `PostgresDialect`, `ClickHouseDialect`, `TrinoDialect`) | `appbuilder/chart/sql/` | Generated SELECTs: quoting, literals, time buckets, quantiles. |
| `WorkbenchService.Dialect` | `datamanagement/workbench/WorkbenchService.java` | Catalogue queries (tables, columns, default schema/database). |
| `SqlTemplateFiller.Dialect` | `appbuilder/query/SqlTemplateFiller.java` | Escaping values filled into SQL templates (backslash vs. standard). |
| `GenerateSql.bucket` | `appbuilder/generate/GenerateSql.java` | Time buckets in generated pages. |
| `JdbcUrl`, `TrinoAccess` | `datamanagement/datasource/service/` | Connection URLs and Trino access per engine. |

The read-only barrier (`DatasetQueryService.validateQuery`) knows the EXPLAIN
forms of all three engines; extend it there - with an explicit list, never "any
word" - when a new form is needed.

When a new engine-specific need comes up, add it to one of these helpers (or a
new one, listed here) so the next caller finds it, rather than hard-coding the
PostgreSQL form at the call site.
