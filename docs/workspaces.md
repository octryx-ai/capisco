# Workspaces

A workspace groups applications for the people who use them, and it owns what is built for them. Every built object
has exactly one owner: one workspace, or **Global**.

| Object | Owner |
|---|---|
| Application | exactly one workspace; its pages and menu entries follow it |
| Workflow, dataset, mapping list | a workspace by default; may be Global |
| Ontology | one per workspace; a Global ontology (administrators) may be assigned to workspaces without their own |
| Data source, connector, service connection, variable | Global (assigned to the workspaces that use them) |

A Global object is visible and usable only in the workspaces it is **assigned** to. Names are unique per owner: two
workspaces may each have a dataset `Customers`, and Global has its own name space.

## Rules the server enforces

- **References.** A page, workflow or dataset may use only objects of its own workspace or Global objects assigned to
  that workspace. A save that names anything else is refused with a message that says which object belongs where.
- **Runs.** A button, grid action or form runs a workflow only when it belongs to the page's workspace or is a Global
  workflow assigned to it. The frontend sends the page (`X-Capisco-Page`); a page the user may not open is refused.
  A name both workspaces use means the page workspace's own workflow.
- **Removing Global objects.** A Global object cannot be deleted, unassigned or moved away while an assigned workspace
  still uses it.
- **Members.** Each workspace lists its **owners** and **builders**. Builders build its applications, pages,
  workflows, datasets, mapping lists and ontology; Global objects are read-only for them. Owners build too, and they manage the
  members, the general settings and the export and import of their workspace. Administrators do everything; changing
  Global objects, assigning them and creating or deleting workspaces stays with them, and they name the first owners
  (Administration > Workspaces). Membership is the right itself: no application role is needed or changed, and
  members keep the application roles that decide which applications they may open. An owner cannot remove themselves
  as owner. The workspace a client sends is only a wish; every save, run and import checks it on the server. Tenants
  and row filters are unchanged and independent of workspaces.

## Workspace settings

Business workspaces show only their applications in the navigation; the build and system tools stay in the
Administration workspace. The gear next to the workspace name (top of the navigation) opens the settings of that
workspace for its owners, builders and administrators (`/workspaces/<key>/settings`):

| Tab | What it holds | Who changes it |
|---|---|---|
| General | name, description, icon, colour, start page | owners, administrators |
| Members | owners and builders | owners, administrators |
| Content | applications and pages, workflows, datasets, mapping lists and the ontology; each row opens its editor in this workspace | builders, owners, administrators |
| Global | the Global objects assigned to this workspace | administrators (read-only for the others) |
| Export / Import | this workspace as a ZIP, and an import into it with the conflict preview | owners, administrators |

The ontology section of Content shows the published version and the open draft with their counts, opens the
ontology editor for this workspace (`/ontology?workspace=key`) and the workspace's objects. Builders reach the editor
only from here; administrators also find it under Administration > Data Management. See [ontology.md](ontology.md).

## Editors

The App Builder pages, workflows, datasets and reference lists work in the workspace you came from: the one named in
the address (`?workspace=key`, as the Content tab links), else the active workspace. They name it at the top instead
of offering a picker; administrators switch with the workspace switcher and see **All workspaces** in Administration.
Lists show **This workspace** and **Global** separately. New objects belong to the context workspace. The workflow editor's **Available in** field shows whether a workflow is for
this workspace only or Global and assigned to chosen workspaces (administrators change it). Administrators move
objects with **Move to Global** and **Move to workspace**; **Copy to workspace** on an application copies its pages,
menu entries and the workspace's own workflows, datasets and mapping lists it uses, assigns the Global objects it uses
to the target, and leaves an independent copy. The built-in workspace **Administration** cannot be deleted.

## Staging

- **Export of a workspace** (`GET /api/staging/export?workspace=key`): everything the workspace owns plus the Global
  objects it uses, with their content. Workflows, datasets and mapping lists carry `ownerWorkspace` (null = Global).
  Connectors and service connections travel too; secrets never travel, only `${NAME}` variables.
  The workspace's team work travels as well: its service target policies (`service-targets/`, current version, with
  the calendar they count in), its team snippets (`snippets/`; personal ones stay) and its workflows' subscriptions to
  workspace events (`event-triggers/`; subscriptions bound to a module account stay). An import saves a policy as a
  new version only when it differs, keeps a snippet's earlier text as a version and adds missing subscriptions.
- **Import into a workspace** (`POST /api/staging/import?workspace=key`, or the only workspace in the file) changes
  only that workspace: an own object of the same name is updated; a same-named object of another workspace stays
  untouched (the bundle's copy gets its own identity); a missing target workspace is created.
- **Global objects in an import:** missing ones are created and assigned, equal ones assigned. One that differs here
  while other workspaces use it is a **conflict** in the preview, with a decision per file (`decisions` as a JSON
  object of path to decision): **keep** the version here (the default), **overwrite** (administrators; the preview
  lists the affected workspaces) or **copy** into the target as a workspace object.
- A mirror import into one workspace deletes nothing outside it.
- **Owners** export and import their workspace too (`workspace=key` is required). Their import keeps only the
  workspace's own applications, pages, menu entries, workflows, datasets, mapping lists and ontology, merges and never mirrors;
  Global objects and platform settings in the file stay as they are here (the preview says what was left out). A file
  whose application belongs to another workspace, or whose objects name another workspace's objects or an unassigned
  Global one, is refused before anything is written.

Connectors resolve `${NAME}` in their service connection's address, user name and secret, as the HTTP node does.

## Migration of existing installations

On the first start after the update, a one-time migration gives every object an owner and writes a report
(Administration > Workspaces > Ownership migration report):

- an application goes to the workspace that lists it; if several do, it goes to the one whose datasets its pages use
  most (the datasets that workspace owns or that its other applications use), else to the one that opens on one of
  its pages, else to the first listing; the report says why and suggests **Copy to workspace** for the others;
- workflows, datasets and mapping lists used by exactly one workspace go to it; the others become Global and are
  assigned to the workspaces that use them;
- data sources, connectors, service connections and variables stay Global and are assigned where they are used;
- nothing is renamed.

Moves, copies and assignments are recorded in the audit trail with the state before and after.

## Extension point

An object kind is one entry of `OwnedKind` (`workspace/ownership`). A kind that may belong to one workspace also has a
`workspace_id` column; reference checks, listings, assignments and staging read the kind from there.
