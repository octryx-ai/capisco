# Security model

How Capisco protects data and who it trusts - one page for reviewers and operators. Settings are listed in
[Configuration](configuration.md); endpoints and who may call them in [REST API](rest-api.md).

Capisco is an alpha: do not run it with production data or expose it to the internet.

## Who may do what

- **Roles.** `ADMIN` administers the installation; `USER` signs in and works with what is shared. App roles (such
  as `IT_AGENT`) are given to people and named by applications, menus, workflow start nodes and approvals.
- **Workspaces.** Each workspace has owners and builders who change what it owns; members use it. Saves, runs and
  imports are checked on the server, not only in the browser. See [Workspaces](workspaces.md).
- **Tenants and rows.** Users belong to tenants; data sources declare how their rows carry the tenant, and queries
  of pages, datasets and the ontology are limited to the user's tenants. `X-Tenant-Id` is only an audit label (see
  below).
- **Datasets and objects.** A dataset's access list names the groups that may read it; ontology object pages and
  record fields follow it, and each record field says who reads and who edits it (members or builders).
- **Conversations.** The team of the owning workspace sees everything; participants outside it (role `EXTERNAL`)
  see only public messages of conversations they take part in. See [Conversations](conversations.md).
- **Workflows.** A start node names the roles that may start it; approvals name the roles that decide and can
  forbid self-approval (four eyes). See [Workflows](workflows.md).

## Sign-in

Sessions last `jwt_expiration` minutes (Administration → Authentication, default 480);
signing out ends all sessions of that user. After `max_login_attempts` wrong passwords an account is locked for
`account_lockout_time` minutes, and one IP address may try `LOGIN_RATE_LIMIT_PER_IP` logins per
`LOGIN_RATE_LIMIT_WINDOW_MINUTES` (default 30 per 5 minutes, per instance). The admin-only registration endpoint is
off unless `registration_enabled` is switched on.

## Single sign-on

An administrator registers the identity provider and switches on
`oauth_enabled`. Every sign-in needs an ID token whose signature is checked against the provider's JWK set URI and
whose issuer (the provider's issuer URI), audience, expiry and nonce match; there is no switch to skip this, so plain
OAuth 2 providers without ID tokens (such as GitHub) are not supported. The client secret is stored encrypted and
never sent back to the browser. A sign-in is linked to an account only by provider and subject: an account that
already exists with the same name or e-mail is never taken over, and the built-in `admin` cannot be used through
single sign-on. Accounts are created at the first sign-in only for a verified e-mail address (`email_verified`) of
the provider's allowed e-mail domains; with no domain configured (the default) nobody is provisioned. New accounts
get the role USER; `OAUTH_ADMIN_GROUPS` (comma separated, exact names) lists the provider groups or roles that grant
ADMIN.

## Sign-in proxy

Off by default (`app.auth.trusted-header.enabled`, environment
`APP_AUTH_TRUSTED_HEADER_ENABLED`). When on, a request with `X-Remote-User` and `X-Remote-Groups` (names set by
`app.auth.trusted-header.user-header` / `.groups-header`) is signed in as that user; `.role-map` (required, e.g.
`ADMIN:ADMIN,ANALYST:USER`) turns proxy groups into roles, `.group-sync` and `.group-map` mirror them as groups.
Whoever can send these headers can be anyone: enable it only when nothing but the proxy can reach the backend.
`APP_AUTH_LOCAL_LOGIN_ENABLED=false` switches the password login off.

## Data sources

Connect every data source with a database user that may only read (`SELECT` grants only) unless
dataset writes are meant to reach it. Pages, datasets and the workbench already run their statements as one
statement on a read-only connection (PostgreSQL `READ ONLY` transaction that is never committed, ClickHouse
`readonly`, the JDBC read-only flag elsewhere), but the database user is the boundary that does not depend on the
application. Page templates fill their placeholders as escaped values; a placeholder inside a quoted name (`"..."`)
is refused.

## Scripts

Workflow and page scripts run in JavaScript or TypeScript on GraalJS with no access to Java
classes, files, processes, environment variables, threads or the network; each run has a statement budget
(`app.script.languages.javascript.max-statements`) and a timeout that cancels it. Groovy and Python are not
shipped: Groovy cannot be sandboxed and would run with the server's privileges, so existing Groovy scripts
return an error and must be rewritten in JavaScript.

## Outbound HTTP

Connectors, workflow HTTP nodes, approved button actions and the webhook, Slack and SMS
notification channels share one client: no redirects, no proxy, a timeout and an answer size limit
(`CONNECTOR_TIMEOUT_MS`, `CONNECTOR_MAX_RESPONSE_BYTES`), and every name is resolved once and checked before the
connection goes to exactly that address. A failed call reports its status, never the answer body.
`CONNECTOR_POLICY_JSON` sets the egress policy: by default only public https targets; private networks (RFC 1918,
CGNAT, IPv6 ULA, cluster names) need `{"allowPrivateNetworks":true}` or the host in `internalHosts`/`allowedHosts`
(targets the operator configures in `app.connectors.targets-json` may use them); plain http to public hosts needs
`allowHttpExternal`; `{"allowExternal":false}` limits an installation to private networks. Loopback targets
only where the operator lists them in `loopbackHosts` (`"127.0.0.1:8080"`, `"localhost"`; with a port only that
port), e.g. mock services on one machine. Link-local and cloud metadata addresses (also as IPv4-mapped, NAT64 or
6to4 IPv6) are never reachable. See [Connectors](connectors.md) for headers, typed values and the audit of connector calls. With a service
connection an HTTP node may only give a path, never a full URL, and flow values are URL-encoded. An approved button
action calls absolute http(s) addresses only, takes placeholders only after the host and never forwards the
approver's sign-in. Staging git remotes use
http(s) under the same policy (checked before each fetch or push, redirects off); the environment-defined remote
(`APP_STAGING_GIT_URL`) may also use private networks.

## Reverse proxy

`APP_BASE_PATH` serves the application under a path prefix such as `/capisco`.
Forwarded headers are resolved by Tomcat (`server.forward-headers-strategy=native`): `X-Forwarded-For` and
`X-Forwarded-Proto` are honoured only from trusted proxies, by default private and loopback addresses. Set
`SERVER_TOMCAT_REMOTEIP_INTERNAL_PROXIES` (a regular expression of proxy IPs) when your TLS proxy has another
address; client IPs in the audit log, the login rate limit and Secure cookies depend on it.

## Browser origins

`CORS_ALLOWED_ORIGINS` (comma separated, environment or `.env`) lists the browser origins allowed to call
the API; default `http://localhost:3000,http://127.0.0.1:3000`.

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

## Audit

Sign-ins (successful, failed, locked, rate-limited) and password changes, changes to workflows, pages, data sources
and the published ontology, record field changes, service target policies and breaches, connector reads, writes and
tests, and staging exports and imports are written to the audit log (`/audit-log`).

## Reporting a vulnerability

Please do not open a public issue. Write to **security@octryx.ai**; details in [SECURITY.md](../SECURITY.md).

## Related

- [Configuration](configuration.md)
- [REST API](rest-api.md)
- [Connectors](connectors.md)
- [Modules](modules.md)
