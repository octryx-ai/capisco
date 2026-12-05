# Changelog

## v0.0.2 (2026-12-05)

- Workflows: conditions see the run's variables by name (`amount > 100`, nested paths, `&&`/`||`); a condition that
  cannot be evaluated now fails its node instead of guessing a branch. Script input arrives as plain JavaScript objects.
- Workflows: approval titles and descriptions fill `${path}` placeholders from the run as plain text; the approval
  panel and inbox show a short input summary (the node's `summaryFields`, otherwise the first scalar inputs).
- Data sources: the write path follows changed credentials (the old pool is closed); deleting a source removes its
  query log and answers 409 with the names of the datasets, workflows, module bindings or housekeeping rules still
  using it; the port is optional with a custom JDBC URL.
- Staging: the ZIP export can be scoped to applications or a workspace plus what they reference (its manifest covers
  no kind, so a mirroring import deletes nothing); workspaces travel by key.
- Widgets: filter bar options from a page query (`optionsQuery`); grids reload after a workflow action or a workflow
  button run finished (a button's `refreshQueries` now re-runs after the run); the approval panel title accepts
  `t:` keys; sunburst and partition keep a drawing height (`chartHeight`, default 280 px) in tiles without a fixed
  height instead of showing only the legend.
- Start-up: the API answers 503 "still starting" until the application reports ready, which it does only after the
  initial administrator, the module tables and the module registration exist; a sign-in in that window no longer counts
  toward the lockout. Each part of the staging export reads in its own transaction, so a missing module table fails
  only its part instead of the whole import preview ("Transaction silently rolled back").
- Workspaces: an optional start path (page or route, e.g. `/page/12`) that opening the workspace leads to; set in
  Administration > Workspaces and carried by the staging export and import.
- Widgets: bignumber sparklines draw again (the width was measured before the box existed); `stat` takes a
  `description` and a history column (`historyField`, `timeField`) with the same sparkline; six-character axis labels
  in heatmap, state timeline, box plot and parallel coordinates are no longer cut one character early; chord, treemap,
  sankey, state timeline, heatmap and radar keep a drawing height (`chartHeight`) in tiles without a fixed height.
- Widgets: the funnel puts stage names in their own wrapping column (`labelWidth`); treemap groups up to three levels
  (`groupField: "site,line"`) and colours by a value (`colorField`), as does the state timeline; scatter and histogram
  pin colours per group value (`colorMap`); radar series labels (`seriesLabels`, columns default to their field label);
  the grid's colour-scale cells use the column's decimals; a filter bar made only of dropdowns shows no
  Apply/Reset (`actionButtons: "always"` keeps them).

## v0.0.1

First public release: an empty Capisco - the framework without any pages, data sources or workflows of its own.

- App Builder: pages from widgets (tables, charts, forms, maps, graphs, timelines and more), page queries, page
  parameters, windows over a page, versions with draft and publish.
- Workflows: visual editor, versions, test runs, approvals, schedules and queue triggers.
- Data: data sources (JDBC, key-value, queues), datasets with columns and metrics, schema modelling, a read-only
  workbench and a query monitor.
- Administration: users, groups, roles, tenants, row-level access, applications and navigation, workspaces,
  languages and translations, banners, help pages, instance design, environment values, business calendars.
- Staging: move a configuration between installations as a reviewed ZIP.
- Assistant: an optional chat assistant through an OpenAI-compatible gateway, shown only when the gateway answers.
- Modules: applications and connector types come from module jars built against `capisco-module-api`
  (`ConnectorProvider` via `ServiceLoader`); ready-made connectors live in the separate modules repository.
- English only: labels of providers, actions and connectors are English text or i18n keys resolved through the
  translation store; dates and numbers follow the UI language through Intl.
