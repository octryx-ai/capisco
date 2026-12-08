# Changelog

## v0.0.7 (2026-12-09)

What a data platform built on Capisco needs from the core: applications embedded in pages at the whole width,
buttons that pass what the page shows to their workflow, and who may read and who queried a table.

### App Builder

- Iframe widget: `fill: window` fills the visible area below its top edge, so the page does not scroll away when the
  embedded application takes the focus; a full-screen toggle; the address follows page parameters; `showHint: false`
  also hides the waiting notice while the address is incomplete.
- Page surface `canvasSurface: edge`: the page drops the shell's margin and a container holding an embedded
  application runs from the navigation to the window's edge without a tile frame.
- Button workflows: texts in `additionalPayload` and the defaults of `requestFields` may name page parameters
  (`${param.x}`), resolved at click time.

### Connectors and data

- Connector calls know their user (`ConnectorCall.caller` in the module API), so a connector can act for the
  signed-in person.
- Page providers `data.usage` (who queried a table through Capisco, from the query log; administrators see all
  users, others themselves) and `data.access` (the datasets on a table with the groups of their access lists).

## v0.0.6 (2026-12-08)

Monitoring in Capisco: logs, traces and metrics on ordinary pages, from ClickHouse with the OpenTelemetry tables or
from module sources, under the tenant rules.

### Telemetry

- Shapes in the module API (`ai.octryx.capisco.moduleapi.telemetry`): log line, span, trace summary, service edge,
  span stats, metric point, with `TelemetryReader` and `TelemetryConnector` for module sources.
- Datasets get a telemetry shape and column roles (dataset editor, step Columns, card Telemetry; `GET`/`PUT
  /api/datasets/{id}/telemetry`), with a suggestion for the OpenTelemetry tables and masked attributes.
- Page providers `telemetry.logs` (lines, facets, histogram, context), `telemetry.traces` (list, trace, edges, rates)
  and `telemetry.metrics` (series, names). The source is pinned on the page; every read runs through the dataset query
  path with its access list, tenant rule, limits and query monitor.

### Widgets

- Log view: search line with field:value tokens and suggestions, log volume per severity, facets with share bars,
  a table with chosen columns and a side window per line (fields, lines around it, trace, workflow actions).
- Trace view: search line, trace durations as points, list with duration bars, waterfall with critical path and the
  trace's log lines.
- Time series (`timeseries`) and Telemetry value (`telemetrystat`): lines, areas or bars, stacked, shared crosshair,
  legend table, units and thresholds; one number with trend and threshold colour.
- Panels follow the page's time range, auto refresh and filters; dragging across a time chart zooms the whole page.
  Any panel opens full screen. One colour per service on the whole page.

### Other changes

- Page time range: a zoom-out button, and widgets can set the range (written into the address).
- A button that starts a workflow by name shows the answer of the workflow's response node.
- A module connector that is also a telemetry source is found behind the core's connector wrapper.
- Charts keep small values apart (0.005 and 0.01) and draw a plain axis when every value is zero.

### Modules for telemetry sources

capisco-modules 0.0.5 adds Loki, Tempo and Elasticsearch/OpenSearch connectors and lets the Prometheus connector feed
the time series widgets; each one is registered like any connector and named in a page query as `connector:<name>`.

### Upgrade notes

- No migration step: the dataset column `telemetry` is added on start.
- Modules built against the module API 0.0.5 keep working; telemetry sources need 0.0.6.

## v0.0.5 (2026-12-08)

Conversations with team work, record fields on ontology types, service targets with working-time clocks, a
module API for messaging (the mail module lives in capisco-modules), one design, and a documentation wiki.

### Conversations, attachments and outbox

- Conversations in the core: entries (received, sent, note, event) with immutable ids, public or internal
  visibility, cleaned HTML, participants and a link to an ontology object or dataset row. The server applies tenant,
  workspace and participant rules on every read: internal entries never reach external participants. REST under
  `/api/conversations`, the page data provider `conversation.entries` for the conversation widget, and the workflow
  nodes Add message and Add note. Merge and split are single transactions with history events; merged references
  keep working as aliases. See docs/conversations.md.
- Attachments (`/api/blobs`) follow the rights of their owner record (conversation entry, ontology object): short
  signed download links, forced download for active types, normalised file names, size limit, quarantine status,
  storage in the database (default) or a directory. See docs/attachments.md.
- Transactional outbox: messages are queued with the business write, sent by a worker under leases with backoff,
  idempotent per channel and key, with an outcome per recipient and an uncertain state that waits for a decision
  (Administration → Messaging → Outbox). See docs/outbox.md.

### Team work on conversations

- Workspace events: a new trigger kind. Subscribed workflows of the event's own workspace run after the change is
  committed, once per key. Core events `conversation.entry-added`, `conversation.participant-added`,
  `conversation.merged`, `conversation.split`, `object.fields-changed`, `target.warning`, `target.breached`; the node
  **Emit event** announces custom ones (`event.<name>`). Chains stop after three levels.
- Watchers (node **Watch conversation**, provider **Conversation watchers**): only readers can watch; notifications
  go out after commit and every watcher is checked again as a reader at that moment.
- Search (provider **Conversation search**): PostgreSQL full text with ranked excerpts, a contains search elsewhere;
  every hit passes the reading rules.
- Snippets: team and personal, versioned, filled only from a conversation the user may fully read
  (`{{record.<field>}}`, `{{me.name}}` and prompts); picker in the composer, node **Fill snippet**.
- Nodes **Merge conversations**, **Split conversation** and **Link conversation to record**
  (`conversation.link-record`, ties a mailed conversation to its ontology object or dataset row).
- People are shown by first and last name in entries, events and `{{me.name}}`, falling back to the user name.
- See docs/team-work.md and docs/conversations.md.

### Record fields

- Ontology types carry record fields stored by Capisco: text, number, date, yes/no, choice (a taxonomy concept),
  object and user. Keys never change; dropped fields are retired and keep their values; publishing refuses kind,
  taxonomy or target changes. Per field: who sees it and who changes it (everyone who sees the object, or builders).
- Saving runs the type's save workflow with the node **Set object fields**; values are checked by kind first, every
  change goes to the field history and the audit trail (`FIELD_CHANGE`).
- Shown on the object page and in the widget **Object fields**; listed through `ontology.objects` as `field.<key>`;
  read by the node **Read object fields**. See docs/ontology.md.

### Service targets

- Business calendars get a time zone and working hours per weekday. Policies (workspace settings -> Content ->
  Service targets) hold targets in working minutes with a warning share and a reopen rule; every save is a version.
- The node **Service targets** starts, pauses, resumes, meets, reopens, reads and changes the policy of an object's
  clocks and returns them (`clocks.<target>.dueAt`, `remaining`). A ticker warns and breaches once per clock and cycle
  (`TARGET_BREACHED` in the audit trail, workspace events for escalation workflows).
- Shown on the object page and in the widget **Service targets**; lists read `target.<key>.state`, `.due` and
  `.remaining`. See docs/service-targets.md.

### Workflow editor

- Every setting in the inspector takes effect: loop list and range, subflow picker, join and aggregator inputs,
  named results, label aliases, typed values; the editor says what a node still needs before it can be saved.
- Nodes are added by drag, click or Enter; a clicked node lands in the middle of the canvas with its settings open.
- Cleanup and Batch show the settings of their step (SQL, Key-Value, Queue, HTTP) with that step's own panel.
- New node **List entry**: adds, changes or ends an entry of a List Manager list as the person the run acts for, only
  on lists released to them; entries are found by a column value or id; dry run and audit (`LIST_ENTRY_*`).
- The List Manager numbers a list's id column when it is left empty and keeps the number on edit.

### Staging

- Service target policies (with their calendars), team snippets and workspace-event subscriptions travel with their
  workspace (`service-targets/`, `snippets/`, `event-triggers/`); the preview shows new and changed ones.

### Design and documentation

- One design: the messaging administration and 37 screens use the shared building blocks; the old UI primitives
  are removed (docs/design.md).
- The docs folder is a wiki: home page, sidebar, getting started, workflows, App Builder, team work, staging,
  security, data, administration, glossary, and generated references for the REST API, configuration, workflow
  nodes and widgets, with screenshots.

### Module API

- New entry points for messaging modules: `InboundAdapterProvider` (accounts with lease, polling, health, backoff,
  secrets as variable references), `MessageChannelProvider` (outbox senders) and `WorkflowExtensionProvider`
  (trigger types and node types for the editor's Extensions group). Account forms are rendered from the module's
  `SettingField` list under Administration → Messaging. See docs/modules.md.
- `PageDataProvider.read(params, limit, pageId)`: providers whose rows depend on the page override it; the
  two-argument `read` stays the default.
- More host services for messaging modules: a record store of their own (`ModuleRecords`, table `module_record`),
  sealing with the secret encryption (`SecretSeal`), the connector egress policy for their own connections
  (`NetworkAccess`), variable resolution and a read-only user lookup. A module places received entries itself when
  it threads on its own (`InboundEntry.placement`), hands over attachments, looks up external ids and participants,
  writes internal events, and sends public messages into a conversation of a workspace with the outbox in the same
  transaction (`appendOutbound`, `replyContext`, `attachment`). See docs/modules.md.
- Settings screens from modules (`AdminSectionProvider`): record lists with forms, buttons and read-only lines,
  rendered as one tab per module under Administration → Messaging; personal screens appear on the profile page.
  An external authorisation returns to `/system/messaging/return/<section>` and is finished with the session.
- Inbound adapters may set a poll interval per account and offer a connection test (button **Test** on the
  accounts list).
- `ConversationGateway.recordFields(workspace, reference)`: the fields of the conversation's record as the signed-in
  caller may read them, e.g. for `{{record.priority}}` in a mail text.
- Mail lives in the separate mail module (IMAP, SMTP, OAuth, threading, identities, signatures); see
  docs/mail-setup.md.


### Connectors

- A connector step after an approval runs as the user who started the workflow, with that person's connector rights,
  and is audited (`CONNECTOR_WRITE`); audit entries of the resumed run name the initiator and add
  `approvedBy=<approver> approval=<id>`. Before, the resumed run had no sign-in and connector steps were refused.
  Parallel branches act as the run's user too.
- REST operations send per-call headers (`"headers": {"Idempotency-Key": "{key}"}`); the OpenAPI import maps
  header parameters except API-key, cookie and content headers.
- Typed parameters (`type`: integer, number, boolean; `minimum`, `maximum`): checked before the call, and a body
  field that is one typed placeholder is sent as that JSON type instead of text. The import takes types from the
  schema; the operations editor has fields for headers and value types and keeps imported parameter details.
- Connector reads are audited (`CONNECTOR_READ`, `CONNECTOR_READ_FAILED`), sampled by default
  (`CONNECTOR_READ_AUDIT`: sampled, all, off). The page data provider `audit.connector-calls` lists connector calls
  for administrators and the owners of the workspaces a connector is assigned to.
- Loopback targets are allowed per policy entry: `{"loopbackHosts":["127.0.0.1:8080"]}` (with a port only that port).

### Approvals

- Workflow approvals of runs that carry no tenant-scoped data are visible to approvers of the workflow's workspace,
  also without a tenant of their own (approver role on the node, if set, plus workspace membership or an
  application of the workspace). Unrestricted runs follow this rule in installations with at most one tenant; runs
  held to tenants keep the tenant check. Button approvals apply the same rule with access to the page.
- Approved `http`, `write` and `kv` button actions fill `${param.x}` and `${filter.x}` from the request.

### Pages and workflows

- Buttons start workflows: grid action buttons offer only Workflow; existing `http`, `write` and `kv` buttons keep
  running and are marked as retired in the editor. See docs/page-queries.md.
- Page parameters can be declared `text` or `number` (page setting `paramTypes`, Data panel): a text parameter stays
  a string literal even with digits only, a number parameter must be a number.
- Data source connections run in `APP_DATASOURCE_SESSION_TIME_ZONE` (default UTC) for PostgreSQL, MySQL/MariaDB and
  H2 instead of the server's zone.
- A provider query with an empty required parameter is not sent; grids and key-value panels show "Needs input".
- A failing named query shows its error text in a grid; before, a column load could clear it.
- The grid's workflow result dialog shows the response node's answer and counts writes to connected systems.
- Script nodes may `return` their answer; the node and the script templates explain `input` and `output`.

### Graph

- Node size by a value: `sizeField` / `targetSizeField` with `sizeScale` (sqrt, linear, log) instead of the degree.
- Icon picker names (Lucide, e.g. `Factory`, `Lightbulb`) render on nodes: the rendered SVG repeated its size
  attributes and was invalid, so the node stayed an empty disc. New built-in icons: factory, cog, line, warehouse,
  wrench, gauge, energy, temperature, lamp, candle, gift, furniture, books, sweets (with aliases such as plant,
  gear, lighting, seasonal).
- Node card: actions can run a workflow (`{label, workflow: {workflowName}}`, the node row as `selectedRow`, the
  page's button behaviour); page links read the node itself (`nodeId`, `nodeLabel`, `nodeGroup`) and are drawn as
  links.
- `captionSize` and `captionMaxWidth`; detail fields take series formats (`currency:GBP:0`); the focus ring keeps the
  `nodeColors` colour of its type; an edge value that only repeats a node type in its colour is listed once in the
  legend and the chips; an auto-fit of a mid-sized graph that zoomed out grows nodes and captions to stay readable.

### Charts and maps

- `palette` (a name such as `green` or `accent`, one colour, or a list) on pivot, calendar heatmap, heatmap,
  choropleth, treemap, sankey, sunburst, partition, parallel coordinates, gantt and the geo map layers; `colorMap`
  (value -> colour or status token) on treemap, sankey, sunburst, partition, parallel coordinates, gantt and geo map
  points and flows.
- Heatmap `valueFormat`; the outline basemap draws land, borders and background from the page's map tokens.
- Stat tiles fill a fixed tile height (`flowHeight`) and line up with bignumber tiles; horizon labels stay inside
  their band; state timeline segments follow `link`; event timeline `toneChips` (counts, plain, off); gauge
  `legendLine`.

### Pages

- Approvals: every summary field a workflow lists (up to 12, `summaryLimit` on the panel); a decision reloads the
  grids and queries of the page.
- Comments: the chip of an imported entry comes from `sourceField` / `sourceLabel`; the history reloads when a form
  submit or workflow reports changed data (forms now send the data-changed event after a successful run).
- Grids: `autoSelectSingleRow`. Context links: `followParam`. Parameter forms mark a required input only after it
  was touched. The page check accepts `${filter.cf.x}` when cross-filtering is on.
- New widget **Conversation** (`conversation`) for record pages: received and sent messages as cards, tinted
  internal notes, events as one-liners, day separators, filter chips, order switch and jump to latest. Reply, Reply
  all, Forward, Add note and New message open an inline composer whose Send starts the configured workflow with a
  mapped input, then reloads the queries. Bodies are plain text or Markdown through the shared sanitiser;
  `hideInternalForRoles` hides internal entries on screen, the page query stays the security boundary. See
  docs/conversation-widget.md.

### Workspaces

- A workspace can carry a theme (Workspace settings -> Theme): accent, page background, header, sidebar and
  navigation colours, and an always-dark shell. It lays over the instance design while the workspace is open; the
  workbench preset no longer hides the page background. The theme and the uploaded icons the pages name travel with
  the export (`icons/<key>.json`, checked again on import).


### Ontology

- Detection runs are kept in the application database (`ontology_detection_jobs`): their state survives a restart, any
  instance answers for them, one run per workspace holds across instances, and a cancel reaches the instance running
  the run. That instance renews a lease (`app.ontology.detection-lease-seconds`, default 60); a run whose instance
  stopped is marked interrupted and frees the workspace. Finished runs go after 90 days (housekeeping).
- Abstract types may carry relations and time events of their own, which every subtype inherits. Publishing checks
  their columns on each concrete subtype's dataset; the object page and the explorer read them from each subtype, and
  grids link the columns on each subtype's dataset. In the editor a relation can start or end at an abstract type
  (its key column is offered) and a time event can move along is-a links to a type above or below its own.
- Detection on ClickHouse: a one-column sorting key that holds no value twice in a bounded sample counts as the table's
  key; without declared foreign keys a key column named after another table gives an is-a link, and a column named
  like a table counts as a reference once the value overlap confirms it. A relation every subtype of a detected
  abstract type shares is suggested once, on the abstract type.
- Object search: facets of a subtype titled only by its key (searched through its ancestor's title) now count its own
  objects instead of leaving the subtype out.
- Explorer: "Expand all" follows every relation of the selected object at once; the graph stops at 150 objects. The
  steps and card positions are kept per user, workspace and start object on the server and replayed through the
  runtime on the next visit; Reset forgets them.
- The editor assigns the Global ontology to workspaces ("Assign to workspaces", administrators, on the Global
  ontology), showing which workspaces use their own ontology instead.
- The ontology file of a staging ZIP (`ontology/<workspace>.json`) is documented in docs/ontology-file.md and can be
  written by hand, for example by a demo pack's installer: elements without a status count as accepted, names, labels
  and keys left out are derived, and whatever would stop a publish in the editor is listed in the import's notes.

### Fixes

- Object fields and Service targets widgets rendered nothing when `objectId` was a page parameter (`${param.x}`).
- Rendering a snippet with record values answered HTTP 500 (a query log write inside a read-only transaction).
- The application did not start with record fields (a component with two constructors), and a new field without
  `required` could not be saved under Jackson 3.
- Dry-run texts of the queue and HTTP steps named the queue as null and used a German word.

- Detection on ClickHouse failed at its first query: the catalog query used a correlated subquery that ClickHouse 24
  refuses.
- Grid object links failed with an error on every ontology that has an abstract type.

### Upgrade notes
- Page SQL on PostgreSQL, MySQL/MariaDB and H2 data sources now runs in UTC. Set
  `APP_DATASOURCE_SESSION_TIME_ZONE` to a zone id, or `jvm` for the previous behaviour.
- Header parameters of OpenAPI documents are now mapped on import; re-import to add them to existing operations.
- Connector reads now add audit entries (sampled); set `CONNECTOR_READ_AUDIT=off` to keep the trail as before.
- `app.connectors.test-loopback-enabled` stays for tests only; use `loopbackHosts` instead.
- Installations from before the ontology get Administration > Data Management > Ontology once at startup (recorded in
  the new table `completed_migrations`); an entry an administrator removes afterwards stays removed.
- New tables, created on first use: `ontology_detection_jobs`, `ontology_explorer_layouts`, `completed_migrations`,
  and for conversations, files, the outbox, modules, record fields and service targets: `conversation*`,
  `stored_blob*`, `outbox_*`, `inbound_*`, `module_record`, `message_id`, `object_field_*`, `service_*`,
  `workflow_trigger_*`.
- The List entry node's settings changed (list, values per column, which entry); workflows that used its earlier
  fields (level, key type) need the node set up again.
  Detection runs that were in progress during the upgrade are lost, as before.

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
