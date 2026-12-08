# Data

Capisco does not keep your business data: it reads it where it lives. A **data source** is the connection, a
**dataset** is what pages, workflows and the ontology read through it.

## Data sources

Data Management → Datasources (`/data-management/datasources`, administrators).

| Kind | What |
| --- | --- |
| `DATABASE` | a JDBC database; the PostgreSQL, ClickHouse and Trino drivers ship with Capisco |
| `REDIS`, `DYNAMODB` | key-value stores, read by key in the workbench and the key-value workflow node |

- **Read-only by default.** Pages, datasets and the workbench run one statement at a time on a read-only connection
  (PostgreSQL `READ ONLY` transactions that are never committed, ClickHouse `readonly`, the JDBC read-only flag
  elsewhere). Still connect with a database user that may only read, unless workflows are meant to write through this
  source; the database user is the boundary that does not depend on Capisco. See
  [Security model](security.md#data-sources).
- **Variables, not secrets in files.** Address, user and password can be `${NAME}` environment values, so the same
  configuration works in every installation (Administration → Environment values, `/environment-values`).
- **Tenants.** A source names the column that carries the tenant; each table is bound to the tenant by its own
  column (`OWN_COLUMN`), through a parent row (`PARENT_ROW`), or not at all (`NO_TENANT`). Queries of users are
  limited to their tenants; a table that is not configured (`UNRESOLVED`) is handled by the mode of the query.
- **Local only.** A source marked local only - and every dataset on it - never travels with [staging](staging.md).
- **Workspaces.** A source is Global and assigned to the workspaces that may use it. See [Workspaces](workspaces.md).
- **Test Connection** checks the connection before anything uses it.

## Datasets

Data Management → Datasets (`/data-management/datasets`).

![Datasets of a workspace](images/data/datasets.webp)

- A dataset is a query (`VIRTUAL`) or fixed rows (`STATIC`) on a data source, with columns (name, label, type,
  active) and metrics.
- Its **access list** names the groups that may read it; ontology object pages and record fields follow it.
- Pages run [page queries](page-queries.md) against datasets; the ontology detects object types from them and each
  object type reads one dataset (see [Ontology](ontology.md)).
- A dataset belongs to a workspace or is Global, and travels with [staging](staging.md) by name.

## Workbench

Workbench (`/data-management/workbench`, administrators): browse tables and columns of a source,
run a read-only query or an `EXPLAIN`, read a key-value store by key, and save a query as a dataset. It also shows how
busy the connection pools are.

## Query monitor

`/query-monitor` (administrators): the queries Capisco ran, grouped and one by one, with timing; what runs right now
(on this instance and on all instances) with a cancel button; `EXPLAIN` and re-run of a logged query; and a trace that
can be switched on for a while.

Two page data providers put the same on a page, for one table (as its name appears in the SQL):

- **`data.usage`** (`table`, `days` 1-90, default 30): per user the queries that named the table, how many failed,
  the last one and the average time. Administrators see every user, everybody else only themselves.
- **`data.access`** (`table`): the datasets whose table or query names it, their workspace and the groups of their
  access lists (readers and writers). Administrators see every dataset, builders those of their workspaces.

## Schema modelling

Schema modelling (`/data-management/modelling`): a model of tables that Capisco can plan into a
database. A plan lists each step, the lock it takes and what it cannot undo, and shows what a change would reach
(datasets, queries and the pages built on them). Guards refuse risky plans before they run; a plan can be reversed,
drift between the model and the database is reported, and partitions are maintained by policy. Plans are audited.

## Housekeeping

`/housekeeping` (administrators): rules that delete old rows of a dataset's table after a number of days (by a time
column and an optional condition), and the settings of Capisco's own housekeeping. Every setting decides what stops
existing; rules travel with staging, the built-in settings stay with each installation.

## Related

- [Page queries, buttons and scripts](page-queries.md)
- [Ontology](ontology.md)
- [Security model](security.md)
- [REST API](rest-api.md#datamanagement)
