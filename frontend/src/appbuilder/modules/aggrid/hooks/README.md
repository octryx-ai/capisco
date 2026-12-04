This directory contains custom hooks extracted from the former monolithic TableComponent implementation.

- `useComponentConfig`: wraps column/action parsing based on component properties.
- `useTableFilters`: encapsulates filter state, query condition building, and saved filter handling.
- `useTableColumns`: deals with column definitions, formatting, and database introspection.
- `useTableData`: loads data (dataset or datasource) and updates column type heuristics.
- `useTableLayout`: caches per-tab layout (order, visibility, widths) and tracks unsaved changes.

Each hook accepts the minimal inputs required to keep TableComponent thin, and they return the values or callbacks needed by the UI layer.
