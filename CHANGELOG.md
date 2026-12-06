# Changelog

## v0.0.4 (2026-12-06)

### Workspaces

- Workspaces own what is built: an application belongs to exactly one workspace (its pages and menu entries follow
  it); workflows, datasets, mapping lists and the ontology belong to a workspace or are Global; data sources,
  connectors, service connections and variables are Global and assigned to the workspaces that use them. Names are
  unique per owner. See docs/workspaces.md.
- The server refuses saves that reference another workspace's object or an unassigned Global object, runs of
  workflows outside the page's workspace (the frontend sends `X-Capisco-Page`), and removing a Global object a
  workspace still uses.
- Members instead of builder menus: each workspace lists owners and builders. Builders build in their workspace;
  owners also manage members, general settings and export/import; administrators do everything. Membership is the
  right, no role is needed, and application roles stay as they are.
- Workspace settings (`/workspaces/<key>/settings`, the gear next to the workspace name): General, Members, Content
  (applications and pages, workflows, datasets, mapping lists and the ontology, each opening its editor in the
  workspace), Global and Export / Import. Business workspaces show only their applications; the platform menu stays
  in Administration.
- Staging: workspace export and import (`workspace=key`) carry ownership, change only the target workspace and
  report differing Global objects as conflicts (keep, overwrite, copy). Owners may export and import their own
  workspace (merge only; Global objects and platform settings are left out).

### Ontology

- Each workspace owns a versioned ontology: object types with is-a hierarchies (abstract types included), relations,
  time events, actions that run workflows, and taxonomies (concept trees with codes, labels and synonyms) that
  classify objects through bound properties. A Global ontology can be assigned to workspaces without their own.
- Detection on a data source assigned to the workspace suggests types, relations, time events, taxonomies (parent
  trees, lookup tables, value lists) and type hierarchies; re-detection keeps decisions; sampled values are not stored.
- Editor (`/ontology?workspace=key`, opened from the workspace settings; administrators also via Administration):
  schema graph with side panel, icon picker, taxonomy and classification review, bulk decisions, version differences.
- Users get object search with type and taxonomy facets, object pages (related objects, concepts, timeline,
  actions), an object explorer and a taxonomy browser; "Add Objects to navigation" puts Objects into the workspace's
  menu. All statements run through the dataset query path, so access lists, row filters and tenants apply.
- Staging carries each published ontology as `ontology/<workspace>.json` with taxonomies and is-a links.

### Approvals with page parameters

- Grid action buttons with `requiresApproval` keep their page parameters and filters: the server builds the run input
  from the saved button when the request is raised, runs exactly that input after approval, and the approval queue
  shows it. Requests raised before still run with their row and inputs.

### Connectors resolve variables

- Connectors resolve `${NAME}` in their service connection's address, user name and secret, like the HTTP node;
  changing a variable reloads them.

### Fixes

- Staging: the ZIP import preview no longer crashes, and Import after a git-target comparison uses that target.
- Staging: a scoped export no longer fails when an object it names is missing from the bundle.
- Running a workflow by name without a page refuses a name several workflows share instead of picking one.

### Upgrade notes

- **Requires Java 25.** Capisco is built for and runs on Java 25 (LTS); on Java 21 the jar stops at once with
  `UnsupportedClassVersionError` (class file version 69.0) before it touches the database. The build uses a Java 25
  toolchain and Gradle 9.9.3; GraalJS for scripts moves to 25.0.5.1. Modules build against `capisco-module-api` with
  a Java 25 toolchain.
- The first start of v0.0.4 runs a one-time ownership migration: an application listed by several workspaces goes to
  the one whose datasets its pages use most (else the one that opens on one of its pages, else the first listing);
  workflows, datasets and mapping lists used by exactly one workspace go to it, the rest become Global and are
  assigned where used; nothing is renamed. Check the report under Administration > Workspaces.
- The installation-wide unique constraint on dataset names is dropped at startup: names are now unique per owner,
  so two workspaces may each have a dataset of the same name.
- Until an administrator names a workspace's owners or builders (Administration > Workspaces), only administrators
  build there. Upgraded installations keep their menus: administrators open the ontology editor from a workspace's
  settings, or add `/ontology` under Data Management in the Administration menu.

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
