# Connectors

A connector publishes the operations of an external service as `connector.<target>.<operation>`: a READ is a page
data provider and a workflow step, a WRITE a workflow step and a page action.
The REST connector covers JSON services; modules add other connector types.

## Setting one up

Administration → **Service connections** has two tabs:

1. **HTTP connections** → **New connection**: a name (workflows and connectors refer to it, not to the address), the
   address up to the host with an optional fixed path prefix, the authentication (none, a key in a header, ...) and
   the secret. A stored secret is never shown again; leaving the field empty keeps it.
2. **Integrations** → **Add connector**: a technical name (the `<target>` in `connector.<target>.<operation>`), the
   service connection, a label (English text or a translation key), the roles that may read and write (empty means
   ADMIN only) and the operations - typed in or imported from an OpenAPI 3 document. **Test** runs an operation
   against the service and is audited.

Administrators assign connectors and service connections to workspaces in the workspace settings (tab **Global**);
the workspace's members see there what it uses. In the workflow editor a connector's operations appear
as steps, and its READ operations are page data providers.

**Staging** carries the registration (`modules/connectors/<name>.json`) with the name of its service connection,
never an address or a secret. The service connection travels on its own, also without its secret: after an import
the staging page says which connections cannot be used yet, with a **Fill in** link to enter address and secret.

## Where connectors may go

The installation's egress policy (`CONNECTOR_POLICY_JSON`, operator only, never in the UI) decides which hosts are
reachable. Administrators see it on the connector page.

| Entry | Meaning |
|---|---|
| `allowExternal` (default `true`) | public https targets |
| `allowHttpExternal` | plain http to public hosts |
| `allowPrivateNetworks` | every private network address (RFC 1918, CGNAT, IPv6 ULA, cluster names) |
| `allowedHosts` | only these hosts; a listed host may also be private |
| `internalHosts`, `deniedHosts` | hosts treated as internal, hosts never reached |
| `loopbackHosts` | loopback targets, e.g. `["127.0.0.1:55625", "localhost"]`; with a port only that port |

Loopback is closed unless a host is listed: a mock service on the same machine is opened explicitly, with its port,
and nothing else on that machine becomes reachable. Link-local and metadata addresses are never reachable.

## REST operations

An operation declares method, path, query, **headers**, body template, parameters and the mapping of the answer.

```json
{
  "id": "create-order", "kind": "WRITE", "method": "POST", "path": "/orders",
  "headers": {"Idempotency-Key": "{key}"},
  "params": [
    {"name": "key", "required": true, "maxLength": 64},
    {"name": "amount", "required": true, "type": "number", "minimum": 0.01},
    {"name": "instant", "type": "boolean"}
  ],
  "body": {"amount": "{amount}", "instant": "{instant}", "note": "Order of {amount}"},
  "result": {"id": "/id"}
}
```

- **Headers** are text templates like the query. An optional placeholder left empty drops its header. Login,
  cookie, framing and content negotiation headers (`Authorization`, `Cookie`, `Host`, `Content-Type`, `Accept` ...)
  cannot be declared; the login belongs to the service connection.
- **Typed parameters**: `type` is `string` (default), `integer`, `number` or `boolean`; `minimum` and `maximum`
  bound numbers. A value that breaks its type or range is refused before any call. A body field that is exactly one
  placeholder of a typed parameter is sent as that JSON type (`"amount": 120.50`, `"instant": true`); text around a
  placeholder stays text. An empty optional typed value leaves the field out.
- **OpenAPI import** maps path, query and header parameters, and takes `type`, `minimum`, `maximum`, `enum`,
  `pattern` and `maxLength` from the schemas. Headers that carry an API key of the document's security schemes,
  cookies and content headers are not mapped. The operations editor keeps these details when saving; headers and
  value types have fields of their own.

## Rights and approvals

A READ or WRITE runs with the rights of the signed-in user (the operation's read or write roles; ADMIN always).
A workflow run continues with the rights of the user it acts for:

- after an **approval** the run continues as the user who started it, with the roles they hold at that moment. Its
  connector steps check those rights, and every audit entry of the resumed run names that user and adds
  `approvedBy=<approver> approval=<id>` (or `rejectedBy=`). A user who no longer exists or is inactive leaves the
  run without rights, so its connector steps are refused;
- parallel branches act as the user of the run.

Who sees and decides a workflow approval: a run held to tenants is visible to callers who cover all of them. A run
held to no tenant carries no tenant-scoped data, so an approver sees it when they hold one of the node's approver
roles (if any) and belong to the workflow's workspace (owner, builder, or a user of one of its applications). An
unrestricted run, for example one started by an administrator, is handled the same way in an installation with at
most one tenant; with more tenants it stays with callers who reach every tenant. A Global workflow needs an approver
role on the node. Button approvals follow the same rule, with access to the page instead of workspace membership.

## Audit of connector calls

| Action | Recorded |
|---|---|
| `CONNECTOR_WRITE`, `CONNECTOR_WRITE_FAILED` | every write |
| `CONNECTOR_TEST`, `CONNECTOR_TEST_FAILED` | every test on the administration page |
| `CONNECTOR_READ`, `CONNECTOR_READ_FAILED` | as configured by `CONNECTOR_READ_AUDIT` |

`CONNECTOR_READ_AUDIT` is `sampled` (default), `all` or `off`. Sampled writes the first read per operation, user and
outcome in each interval (`CONNECTOR_READ_AUDIT_INTERVAL_SECONDS`, default 300) with `calls=<n>`, the calls it
stands for. Entries carry target, caller (`via=page`, `workflow`) and parameter names, never values.

The data provider **`audit.connector-calls`** shows these entries on a page: time, user, kind, outcome, connector,
operation, caller, approver and details, filtered by `target`, `kind` (read, write, test), `outcome` (ok, failed)
and `days` (1-90, default 7). Administrators see every connector, workspace owners the connectors assigned to their
workspaces; anyone else gets `pageProvider.connectorCalls.denied`. User and approver are personal columns.

## Workflow results

The run summary counts writes to connected systems (`connectorWrites`) next to changed records, and a grid button's
result dialog shows the answer of the workflow's response node: its `message` (or the text it returns) as the
sentence and its other plain fields as a list.
