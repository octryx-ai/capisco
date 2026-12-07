# Capisco

**An open-source framework for internal applications.** Build pages from widgets on top of your own databases,
automate the work behind them with visual workflows, and run it all with users, roles, tenants and row-level access.
Self-hosted. Capisco ships empty: no pages, data sources or workflows of its own - you bring the data and build the
applications.

## Status: v0.0.4

Early and changing: expect rough edges and breaking changes. Do not run this alpha with production data or expose it
to the internet.

> **No warranty - use at your own risk.** Capisco is provided "AS IS", without warranties or conditions of any kind.
> To the extent permitted by applicable law, the authors and contributors are not liable for any damages arising from
> its use (Apache License 2.0, sections 7 and 8).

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

## Configuration notes

- **Languages.** Capisco ships English. Other languages are added in the i18n module (Administration → Languages):
  translate the texts by hand, or let the optional assistant gateway propose translations.
- **Map tiles.** Map widgets use the public OpenStreetMap tile server (`https://tile.openstreetmap.org`) when no tile
  URL is configured. That server is subject to the
  [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/) and is not meant for production
  traffic: configure your own tile server (the widget's tile URL) for production use.
- **Behind a reverse proxy.** `APP_BASE_PATH` serves the application under a path prefix such as `/capisco`.
  Forwarded headers are resolved by Tomcat (`server.forward-headers-strategy=native`): `X-Forwarded-For` and
  `X-Forwarded-Proto` are honoured only from trusted proxies, by default private and loopback addresses. Set
  `SERVER_TOMCAT_REMOTEIP_INTERNAL_PROXIES` (a regular expression of proxy IPs) when your TLS proxy has another
  address; client IPs in the audit log, the login rate limit and Secure cookies depend on it.
- **Sign-in protection.** Sessions last `jwt_expiration` minutes (Administration → Authentication, default 480);
  signing out ends all sessions of that user. After `max_login_attempts` wrong passwords an account is locked for
  `account_lockout_time` minutes, and one IP address may try `LOGIN_RATE_LIMIT_PER_IP` logins per
  `LOGIN_RATE_LIMIT_WINDOW_MINUTES` (default 30 per 5 minutes, per instance). The admin-only registration endpoint is
  off unless `registration_enabled` is switched on.
- **Scripts.** Workflow and page scripts run in JavaScript or TypeScript on GraalJS with no access to Java
  classes, files, processes, environment variables, threads or the network; each run has a statement budget
  (`app.script.languages.javascript.max-statements`) and a timeout that cancels it. Groovy and Python are not
  shipped: Groovy cannot be sandboxed and would run with the server's privileges, so existing Groovy scripts
  return an error and must be rewritten in JavaScript.
- **Outbound HTTP.** Connectors, workflow HTTP nodes, approved button actions and the webhook, Slack and SMS
  notification channels share one client: no redirects, no proxy, a timeout and an answer size limit
  (`CONNECTOR_TIMEOUT_MS`, `CONNECTOR_MAX_RESPONSE_BYTES`), and every name is resolved once and checked before the
  connection goes to exactly that address. A failed call reports its status, never the answer body.
  `CONNECTOR_POLICY_JSON` sets the egress policy: by default only public https targets; private networks (RFC 1918,
  CGNAT, IPv6 ULA, cluster names) need `{"allowPrivateNetworks":true}` or the host in `internalHosts`/`allowedHosts`
  (targets the operator configures in `app.connectors.targets-json` may use them); plain http to public hosts needs
  `allowHttpExternal`; `{"allowExternal":false}` limits an installation to private networks. Loopback targets
  only where the operator lists them in `loopbackHosts` (`"127.0.0.1:8080"`, `"localhost"`; with a port only that
  port), e.g. mock services on one machine. Link-local and cloud metadata addresses (also as IPv4-mapped, NAT64 or
  6to4 IPv6) are never reachable. See docs/connectors.md for headers, typed values and the audit of connector calls. With a service
  connection an HTTP node may only give a path, never a full URL, and flow values are URL-encoded. An approved button
  action calls absolute http(s) addresses only, takes placeholders only after the host and never forwards the
  approver's sign-in. Staging git remotes use
  http(s) under the same policy (checked before each fetch or push, redirects off); the environment-defined remote
  (`APP_STAGING_GIT_URL`) may also use private networks.
- **Data sources.** Connect every data source with a database user that may only read (`SELECT` grants only) unless
  dataset writes are meant to reach it. Pages, datasets and the workbench already run their statements as one
  statement on a read-only connection (PostgreSQL `READ ONLY` transaction that is never committed, ClickHouse
  `readonly`, the JDBC read-only flag elsewhere), but the database user is the boundary that does not depend on the
  application. Page templates fill their placeholders as escaped values; a placeholder inside a quoted name (`"..."`)
  is refused.
- **Time zone.** `APP_DEFAULT_TIME_ZONE` (an IANA id, default `UTC`) is the zone of report period presets such as
  "today" when the request names none.
- **Single sign-on (OpenID Connect).** An administrator registers the identity provider and switches on
  `oauth_enabled`. Every sign-in needs an ID token whose signature is checked against the provider's JWK set URI and
  whose issuer (the provider's issuer URI), audience, expiry and nonce match; there is no switch to skip this, so plain
  OAuth 2 providers without ID tokens (such as GitHub) are not supported. The client secret is stored encrypted and
  never sent back to the browser. A sign-in is linked to an account only by provider and subject: an account that
  already exists with the same name or e-mail is never taken over, and the built-in `admin` cannot be used through
  single sign-on. Accounts are created at the first sign-in only for a verified e-mail address (`email_verified`) of
  the provider's allowed e-mail domains; with no domain configured (the default) nobody is provisioned. New accounts
  get the role USER; `OAUTH_ADMIN_GROUPS` (comma separated, exact names) lists the provider groups or roles that grant
  ADMIN.
- **Sign-in proxy (trusted headers).** Off by default (`app.auth.trusted-header.enabled`, environment
  `APP_AUTH_TRUSTED_HEADER_ENABLED`). When on, a request with `X-Remote-User` and `X-Remote-Groups` (names set by
  `app.auth.trusted-header.user-header` / `.groups-header`) is signed in as that user; `.role-map` (required, e.g.
  `ADMIN:ADMIN,ANALYST:USER`) turns proxy groups into roles, `.group-sync` and `.group-map` mirror them as groups.
  Whoever can send these headers can be anyone: enable it only when nothing but the proxy can reach the backend.
  `APP_AUTH_LOCAL_LOGIN_ENABLED=false` switches the password login off.
- **Monitoring alerts.** Off by default (`app.monitoring.alerts.enabled`). When on, one instance polls the connector
  READ operation named by `app.monitoring.alerts.target` and `.operation` (optional `.query`) for firing alerts and
  turns them into notifications and an administrator banner (`.banner`); `.tenant-roles` lists roles of tenant users
  who are notified too. The poll itself reads without row-level restrictions.
- **CORS.** `CORS_ALLOWED_ORIGINS` (comma separated, environment or `.env`) lists the browser origins allowed to call
  the API; default `http://localhost:3000,http://127.0.0.1:3000`.
- **Containers.** The optional Spring profile `container` (`SPRING_PROFILES_ACTIVE=container`) logs to stdout only and
  keeps working files under `/tmp`, for a read-only root filesystem.

## Trust model

- **Modules are trusted code.** A module jar runs inside the backend process with all of its privileges (database,
  stored secrets, network). The module API is a contract, not a sandbox: install only modules you would deploy as
  your own code.
- **ADMIN configures server-side integrations.** Administrators set data sources, connectors, git targets and
  notification channels that the server itself uses. Connectors, git targets and notification channels stay within
  the egress policy above. Data-source connections (JDBC, Redis, Kafka, ActiveMQ, Cassandra, DynamoDB) are outside
  the egress policy: an administrator can point a data source and its connection test at any host the server
  reaches, including loopback and internal addresses. Two server directories are off unless set:
  `APP_STAGING_FOLDER_BASE` is the only directory below which a git FOLDER target may read and write;
  `APP_TRINO_TOKEN_DIRECTORY` is the only directory a Trino data source may read its token file from. System trees
  such as `/proc` are never accepted.
- **Page editors are trusted.** A page's `runJavaScript` action runs JavaScript written by an editor in the browser
  session of everyone who opens the page, with that viewer's rights. The iframe widget embeds its page with the
  sandbox `allow-scripts allow-forms allow-popups allow-same-origin` by default, and an editor can switch the sandbox
  off. Give page editing only to people you would let act on behalf of your users.
- **`X-Tenant-Id` is an audit label.** The header names the tenant in workflow runs, approvals and audit entries. It
  is not an access control and never decides which rows a user may read - that follows the signed-in user's tenant
  assignment.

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
java -Dloader.path=plugins/ -jar build/libs/capisco-0.0.4.jar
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
