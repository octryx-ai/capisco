# Staging

Staging moves a configuration from one installation to another - development to test to production - as a ZIP of
plain JSON files you can review, diff and keep in git. It carries what was built (applications, pages, workflows,
datasets, the ontology and more), never the data in your databases and never secrets.

## When to use it

- Promote what a team built from a development installation to production.
- Ship a ready-made solution: the [demo packs](https://github.com/octryx-ai/capisco-demo-packs) are staging ZIPs with
  an installer.
- Keep a workspace's configuration in git and compare it with what an installation holds.

## Export

![Staging: targets, mirror switch and what this installation would export](images/staging/staging.webp)

`GET /api/staging/export` (Administration → Staging, `/staging`):

| Scope | Request | Carries |
| --- | --- | --- |
| Everything | no parameter | the whole configuration |
| Applications | `?applications=a,b` | the applications with their pages, menu entries and everything they name: workflows, datasets, data sources, dialogs, themes, icons, the variables of their connections |
| A workspace | `?workspace=key` | everything the workspace owns and the Global objects it uses, its ontology, service target policies with their calendars, team snippets and event triggers |

A scoped export has a manifest that covers no kind, so even a mirroring import of it deletes nothing in the target.
Ids never travel: objects name each other by name or uuid. Data sources and connectors travel with `${NAME}`
variables in place of addresses, users and secrets; each installation sets those variables (Administration →
Environment values).

## Import

1. **Preview** (`POST /api/staging/import/preview`): every file is compared with what is here - new, changed,
   unchanged, or a conflict - with the fields that differ.
2. **Import** (`POST /api/staging/import`), with options:
   - `publish` publishes imported pages and workflows;
   - `mirror` also deletes here what the export's kinds no longer contain (whole exports only);
   - `force` imports although objects here changed since they were last imported;
   - `workspace=key` imports into that workspace only.
3. The answer lists what was created, updated and skipped, with notes such as "data source created - needs address
   and credentials here".

An import into a workspace changes only that workspace. Global objects that differ here while other workspaces use
them are conflicts with a decision per file: keep, overwrite or copy into the workspace. Workspace owners may export
and import their own workspace; their import never touches Global objects or platform settings. The rules in detail:
[Workspaces → Staging](workspaces.md#staging).

## Git targets

Administrators register git targets (a remote or a server folder) and push an export to them, pull from them, or
diff a target against the installation (`/api/staging/targets`). Git remotes use http(s) under the egress policy of
[Security model](security.md#outbound-http).

## What never travels

Secrets and passwords, users and their passwords, the rows of your databases, conversations and their messages,
service target clocks, record field values, workflow runs and the audit log. Personal snippets and trigger
subscriptions bound to a module account stay too.

## Reference

| Endpoint | Who |
| --- | --- |
| `GET /api/staging/export` | administrators; owners of the workspace for `?workspace=key` |
| `POST /api/staging/import/preview`, `POST /api/staging/import` | administrators; owners of the workspace for their workspace |
| `/api/staging/targets` | administrators |

## Related

- [Workspaces](workspaces.md#staging)
- [Ontology file](ontology-file.md)
- [Security model](security.md)
