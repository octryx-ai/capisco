# Changelog

## Unreleased

- Grid action buttons with `requiresApproval`: a workflow button no longer loses its page parameters. The grid sends
  the page parameters and filters with the request; the server builds the run input from the saved button (row cut
  to `workflowFields`, dialog inputs, `workflowInput` with `${param.x}`, `${filter.x}`, `${input.x}`, `${field}` and
  `${user.username}` from the sign-in) when the request is raised, and runs exactly that input after the approval.
  Every placeholder becomes one JSON value, engine control keys are dropped, and fixed values that are not a JSON
  object refuse the request. The approval queue and the approve dialog show the captured input. Requests raised
  before this change still run with their row and inputs.

## v0.0.3 (2026-12-05)

- Dependencies: i18next 27 and react-i18next 18 with one shared translate-function type; vite, vitest, DOMPurify,
  react-router and further security updates.
- Tenant list loads tenants and aliases together; KPI sparklines fit their tile.
- Staging: a scoped export follows workflows run by name (grid `actionButtons[].workflow`, a button's or event
  handler's `workflowName`) with the data sources and variables they use; a workspace start path that routes to a page
  leaves with the page uuid and arrives with the target's page id (workspaces are now imported after the pages).
- Staging: an object that no longer exists here (for example after an uninstall) is no longer a conflict in the import
  preview or the import guard; the import only creates it again.
- Workflows: placeholders take a default, `${path|-}` shows the text after `|` when the value is missing or empty
  (approval titles and descriptions, and every other text placeholder); the condition and approval panels explain
  that conditions write a list position as `[0]` and placeholders as `.0.`.
- Grid action buttons: `workflowInput` fills `${param.x}`, `${filter.x}`, `${input.x}` and `${field}` before it is
  read, so a one-record page passes its page parameter without a selected row; request fields take options from a
  page query (`optionsQuery`, read again whenever the dialog opens); the request, confirmation and result dialogs
  have `role="dialog"` and are labelled by their title; a run paused at an approval or a timer says what it waits
  for instead of "Finished". A standalone `button` asks for `requestFields` or a managed `requestDialogId` before
  its workflow runs.
- Widgets: treemap groups name themselves in their top-left tile and keep a wider gap, also with `colorField`; grid
  date columns can drop the zone name after a converted time (`showTimeZone: false`); bignumber keeps its sparkline
  in short tiles (e.g. 118 px) by tightening the gaps, always aligns its value to the top and can hide the absolute
  change (`showAbsoluteDelta: "false"`); event timeline band labels stay inside their band; graph node types take an
  inline colour (`nodeColors`) and an edge value named like a node type shares its colour; histogram groups up to
  eight (`maxGroups`, default 4); chart right-axis series can keep their plain name (`markRightAxis: "false"`); stat
  labels can stay as written (`uppercaseLabel: "false"`); reference comparison draws no empty notice box; notes
  under a chart (truncation, skipped rows, hints) can move into the title tooltip (`showNotes: "false"`).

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
