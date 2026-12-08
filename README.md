# Capisco

**An open-source framework for internal applications.** Build pages from widgets on top of your own databases,
automate the work behind them with visual workflows, and run it all with users, roles, tenants and row-level access.
Self-hosted. Capisco ships empty: no pages, data sources or workflows of its own - you bring the data and build the
applications.

## Status: v0.0.6

Early and changing: expect rough edges and breaking changes. Do not run this alpha with production data or expose it
to the internet.

> **No warranty - use at your own risk.** Capisco is provided "AS IS", without warranties or conditions of any kind.
> To the extent permitted by applicable law, the authors and contributors are not liable for any damages arising from
> its use (Apache License 2.0, sections 7 and 8).

**Documentation: [docs/README.md](docs/README.md)** - getting started, concepts, every widget, team work,
workflow nodes, settings, security and endpoints.

## What is in it

- **App Builder** - pages from widgets: tables, charts, forms, maps, graphs, timelines, KPI tiles and more; page
  queries against your datasets, page parameters, windows over a page, versions with draft and publish.
- **Workflows** - a visual editor with conditions, decision tables, HTTP calls, data queries, approvals, queues and
  timers; versions, test runs and schedules. Conditions are JavaScript with the run's variables in scope
  (`amount > 100`, `order.data[0].status === 'open'`); one that cannot be evaluated fails its node.
- **Data** - data sources (JDBC databases, key-value stores, queues), datasets with columns and metrics, schema
  modelling, a read-only workbench and a query monitor.
- **Ontology** - each workspace owns a versioned model of its business objects on top of the datasets: object types
  with is-a hierarchies, relations, timelines and taxonomies that classify objects (concept trees with synonyms). It is
  detected from keys, foreign keys, self-referencing and lookup tables and few-value columns, reviewed in a graph editor
  opened from the workspace settings and published by the workspace's owners and builders. Users search objects with
  taxonomy facets, open an object page with related objects, concepts, timeline and actions, explore objects as a
  graph and browse taxonomies; grids can link key columns to it. See [docs/ontology.md](docs/ontology.md).
- **Record fields and service targets** - fields Capisco stores on ontology objects (priority, owner, review date)
  with rights per field and a history, and service targets that count working time against business calendars,
  pause, warn and breach. See [docs/ontology.md](docs/ontology.md) and [docs/service-targets.md](docs/service-targets.md).
- **Conversations and team work** - conversations on records with internal notes, attachments, an outbox, watchers,
  search, snippets, merge and split, and workspace events that start workflows. Channels such as mail come from
  modules. See [docs/conversations.md](docs/conversations.md) and [docs/team-work.md](docs/team-work.md).
- **Telemetry and monitoring** - logs, traces and metrics on ordinary pages: a log search with facets and a side
  window per line, traces as points and waterfalls, time series with a shared crosshair and drag-to-zoom, values with
  thresholds and a service map, all under the tenant rules. ClickHouse with the OpenTelemetry tables works out of the
  box; modules add other sources. See [docs/telemetry.md](docs/telemetry.md).
- **Modules** - jars that add connector types, inbound adapters, message channels, workflow nodes and settings
  screens through a small API. See [docs/modules.md](docs/modules.md).
- **Administration** - users, groups, roles, tenants, row-level access, applications and navigation, workspaces (each
  with an optional start path it opens at), languages and translations, banners, help pages, instance design.
- **Workspaces** - each workspace owns what is built in it: applications, pages, workflows, datasets, mapping lists and
  its ontology; shared objects are Global and assigned to the workspaces that use them. The gear next to the workspace
  name opens its settings (general, members, content with the ontology, Global objects, export and import) for its
  owners, builders and administrators. Saves, runs and imports are checked on the server. See
  [docs/workspaces.md](docs/workspaces.md).
- **Staging** - move a configuration between installations as a reviewed ZIP, whole or scoped to some applications
  or a workspace (`GET /api/staging/export?applications=a,b` or `?workspace=key`); an import into a workspace changes
  only that workspace.
- **Assistant** - an optional chat assistant through an OpenAI-compatible gateway.

## Run it locally

You need Docker, Java 25 and Node.js 22 or newer.

```bash
git clone https://github.com/octryx-ai/capisco.git && cd capisco

# 1. Database (PostgreSQL 16 on 127.0.0.1:5432; set CAPISCO_DB_PORT to use another port)
docker compose up -d db

# 2. Backend on http://localhost:8081
cd backend
cp .env.example .env
# fill in .env:
#   JWT_SECRET=<output of: openssl rand -base64 64 | tr -d '\n'>
#   JASYPT_ENCRYPTOR_PASSWORD=<output of: openssl rand -hex 16>   (keep it: it decrypts stored secrets)
#   SPRING_DATASOURCE_PASSWORD=capisco
./gradlew bootRun

# 3. Frontend on http://localhost:3000 (second terminal)
cd frontend
npm ci --legacy-peer-deps
REACT_APP_BACKEND_URL=http://localhost:8081 npm run dev
```

The backend reads `backend/.env` (`KEY=value` lines) when it is started from the `backend` directory; environment
variables of the same name take precedence, so you can also `export` the values instead. `.env` is ignored by git.

On the first start the backend creates the administrator `admin` with a random initial password and prints it
once to the log (look for "Default administrator 'admin' created with a generated initial password"). To choose it
yourself, set `APP_ADMIN_INITIAL_PASSWORD` before the first start; it is only used when the administrator is created.
Until the start-up work is done (administrator, module tables, module registration) the API answers 503 "still
starting"; the readiness probe turns ready at the same moment. Open <http://localhost:3000> and sign in as `admin` with
that password. Capisco then asks for a new password (at least
12 characters) before anything else opens; the same happens to any user whose password an administrator set or reset.

## Configuration and security

Every environment variable is listed in [docs/configuration.md](docs/configuration.md). Sign-in protection, single
sign-on, the sign-in proxy, scripts, outbound HTTP and its egress policy, data sources, reverse proxies and the trust
model (modules, administrators and page editors are trusted; `X-Tenant-Id` is only an audit label) are explained in
[docs/security.md](docs/security.md). A few settings to know early:

- **Languages.** Capisco ships English. Other languages are added in the i18n module (Administration → Languages):
  translate the texts by hand, or let the optional assistant gateway propose translations.
- **Map tiles.** Map widgets use the public OpenStreetMap tile server when no tile URL is configured; that server is
  subject to the [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/) and is not meant for
  production traffic.
- **Time zone.** `APP_DEFAULT_TIME_ZONE` (an IANA id, default `UTC`) is the zone of report period presets.
- **Containers.** The Spring profile `container` (`SPRING_PROFILES_ACTIVE=container`) logs to stdout only and keeps
  working files under `/tmp`, for a read-only root filesystem.

## Modules

The core is the framework; ready-made integrations are **modules** that live in their own repository,
[`octryx-ai/capisco-modules`](https://github.com/octryx-ai/capisco-modules), and are shipped separately, for example
the Prometheus connector. A module is a jar built
only against `modules/capisco-module-api` - it never sees core classes.

Modules contribute through Java's `ServiceLoader` only - a module jar registers no Spring beans, and its classes are
never component-scanned into the core.

What a module can contribute today:

- **Applications** - a `CapiscoModuleDescriptor` (start tile, menu, API paths, data source needs, default roles) named
  in `META-INF/services/ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor`.
- **Connector types** - a `ConnectorProvider` named in
  `META-INF/services/ai.octryx.capisco.moduleapi.connector.ConnectorProvider`. Capisco finds it with `ServiceLoader`
  at start and registers its connector types next to the core's REST connector; an administrator then registers
  targets of that type under Administration → Integrations.
- **Inbound adapters, channels and workflow extensions** - `InboundAdapterProvider`, `MessageChannelProvider` and
  `WorkflowExtensionProvider`: long-running readers (lease per account, health, backoff), senders for the
  transactional outbox, and workflow trigger and node types. They use the core's conversation, attachment and outbox
  contracts through `MessagingHost`; see [docs/modules.md](docs/modules.md).
- **Telemetry sources** - a connector that also implements `TelemetryConnector` reads logs, spans and metrics in the
  shapes of `ai.octryx.capisco.moduleapi.telemetry`; pages then use it as `connector:<target>`, see
  [docs/telemetry.md](docs/telemetry.md).
- **Settings screens** - `AdminSectionProvider`: record lists, forms and buttons the host renders under
  Administration → Messaging (personal ones on the profile page). Mail (IMAP, SMTP, OAuth) is such a module; see
  [docs/mail-setup.md](docs/mail-setup.md).

A module (descriptor or connector) that fails to load, throws or has an invalid id is logged and left out - it never
stops Capisco. The contract is documented in `ai.octryx.capisco.moduleapi.connector` (package-info).

Installing a module jar:

```bash
# development: run the backend with the module jars of a folder on the class path
cd backend
./gradlew bootRun -PmodulesDir=/path/to/capisco-modules/prometheus/build/libs

# a built jar: the boot jar starts with Spring Boot's PropertiesLauncher, so a plugins folder is enough
java -Dloader.path=plugins/ -jar build/libs/capisco-0.0.6.jar
```

Settings of a module connector live below `app.connectors.<type>.` (environment `APP_CONNECTORS_<TYPE>_...`).

Building a module against the API before it is published: use a Gradle composite build of this repository (the
modules repository does this by default), or publish the API to your local Maven repository with
`cd backend && ./gradlew :capisco-module-api:publishToMavenLocal` and build the module with `-Pcapisco.api=mavenLocal`.
Once the API is published, a module depends on `ai.octryx:capisco-module-api:<version>` like any other artifact.

## Development

| Part | Checks |
| --- | --- |
| `backend/` (Spring Boot, Java 25) | `./gradlew test` |
| `frontend/` (React, Vite, TypeScript) | `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build` |
| `modules/capisco-module-api/` | the contract modules implement (built and tested with the backend) |

Contributions are welcome - see [CONTRIBUTING.md](CONTRIBUTING.md). Everyone taking part follows the
[Code of Conduct](CODE_OF_CONDUCT.md).

## Reporting a vulnerability

Please do not open a public issue. Write to **security@octryx.ai** with the steps to reproduce; you will get an answer
within a few working days. Details and supported versions: [SECURITY.md](SECURITY.md).

## License

Apache License 2.0 - see [LICENSE](LICENSE) and [NOTICE](NOTICE).
