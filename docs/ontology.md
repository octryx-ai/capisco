# Ontology

The ontology describes the business objects of a workspace on top of its datasets: which kinds of objects exist, how
they relate, how they are classified and what happens to them over time. Each workspace owns one ontology, versioned,
built by the workspace's owners and builders (or an administrator) from suggestions, and used by everybody through object search,
the object page, the object explorer, the taxonomy browser and object links in grids.

## Ownership

An ontology is an owned object like a dataset (`OwnedKind.ONTOLOGY`, table `ontologies`): it belongs to one workspace,
or it is the Global ontology that only administrators edit and assign to workspaces ("Assign to workspaces" in the
editor on the Global ontology). A workspace's runtime uses its own ontology, else the Global one when it is assigned to
the workspace.

- **Who edits** - administrators edit every ontology; the owners and builders of a workspace edit its ontology, as
  they build everything else there (see [workspaces.md](workspaces.md)). No role is needed; everybody else is refused,
  at the endpoint and in the service.
- **What it may name** - the datasets of an ontology and the workflows of its actions are resolved by name inside its
  workspace: the workspace's own objects or Global ones assigned to it. Publishing lists every reference to another
  workspace's object, like any other save in a workspace.
- **Detection** reads only data sources assigned to the workspace; accepting a type creates its dataset in the
  workspace. Sampling settings of a data source stay with administrators.

## Model

- **Object type** - a dataset (by name), a key column, a title column, a name, a plural and an icon of the icon library.
  Besides dataset columns it may carry record fields (see [Record fields](#record-fields)).
  Its properties are dataset columns with a kind (`TIME`, `AMOUNT`, `STATUS`, `COUNTRY`, `TEXT`, `KEY`), a visible flag
  and optionally a taxonomy. A type may name a custom object page and list **actions**: buttons on its object page, each
  running a workflow of the workspace.
- **Is-a link** - a type extends another and inherits its properties, relations, time events and actions. A super
  type is either concrete (its table holds the rows of all subtypes, which share its key) or **abstract** (no dataset;
  its properties are columns all subtypes share). An abstract type may carry relations and time events of its own: the
  columns they use must be on every concrete subtype's dataset, and every subtype inherits them.
- **Relation** - from a source type to a target type: a source column that matches a target column; 1:1, n:1, or n:m
  through a link dataset. Each relation has a forward and a backward name.
- **Time event** - a dataset with a time column and a column that references an object type; its rows form the
  object's timeline.
- **Taxonomy** - a named tree of concepts: code, preferred label, synonyms, description and broader concept. A
  workspace has any number of them (product categories, asset classes, risk types). A property bound to a taxonomy
  classifies its objects: a value names a concept by code, or else by preferred label or synonym (case and outer spaces
  do not matter). An object then carries its concept and every broader concept.
- **Provenance** - every element records why it was suggested (signals such as `primary-key`, `foreign-key`,
  `name-pattern`, `value-overlap`, `self-reference`, `lookup-table`, `few-values`, `shared-key`, `shared-columns`,
  `manual`), a score, the match rate where measured, and who decided when.

An ontology has at most one draft and one published version; publishing archives the previous version, and an archived
version can be published again. Only accepted elements reach the runtime.

## Detection

Detection reads one database source (PostgreSQL or ClickHouse) in the background, over the source's read-only
connection, every query under the query monitor with a timeout (`app.ontology.detection.query-timeout-seconds`,
default 30). It can be cancelled. ClickHouse declares no foreign keys and its sorting key need not be unique: a
one-column sorting key counts as the table's key once a bounded sample (100,000 rows) holds no value twice, and
references come from names confirmed by value overlap.

A run is recorded in the table `ontology_detection_jobs`, so its state survives a restart and every instance answers for
it. One run per workspace holds across instances; the instance running it renews a lease
(`app.ontology.detection-lease-seconds`, default 60), a cancel sent to any instance stops it at the next renewal, and a
run whose instance stopped is marked interrupted (the draft is unchanged) and frees its workspace. Finished runs are
removed after 90 days by housekeeping.

- Keyed tables make object types, foreign keys n:1 or 1:1 relations, two-key link tables n:m relations, keyless tables
  with a time column and a reference time events. Name-pattern references (`customer_id`, or a column named like a
  table such as `asset_class`) count only when at least 90 % of a bounded sample matches.
- **Taxonomies** - a self-referencing table (`parent_id`, by foreign key or by name) becomes a concept tree; a small
  shared table of code and label that another table points at (no tenant or user column, at most two columns beside
  the key, at most 200 rows) becomes a flat taxonomy; a text column whose bounded sample holds 2 to 30 distinct values
  becomes a value list named after its table ("Asset status"). Free text, references, people and country columns are
  left out. Columns pointing at a taxonomy are bound to it. Value lists follow the source's sampling settings: no
  sampling, no value lists.
- **Type hierarchy** - a table whose key references another table's key (by foreign key, or by name where none is
  declared) extends that table's type (the key is then no relation of its own); tables sharing most columns under the
  same key name get an abstract super type, named by a word all their names share. A relation every subtype of such an
  abstract type has the same way is suggested once, on the abstract type.

Concepts read from tables and value lists are what a taxonomy is made of and are stored in the draft; the overlap
samples of name-pattern references stay in memory, and no sampled value reaches the query log.

Re-detecting merges into the draft: decided elements keep their decision (an element no longer found is marked
`missing-in-source`), open suggestions are replaced and only what is new is added and counted.

## Editor

`/ontology?workspace=<key>` opens the ontology of a workspace (administrators also `_global`). Owners and builders open
it from the workspace settings (gear next to the workspace name > Content > Ontology), which also show the published
version, the open draft and a link to the workspace's objects; administrators also find it under Administration >
Data Management (installations from before the ontology get that entry once at startup; an entry removed afterwards
stays removed). The editor links back to the workspace settings.

- **Types** - a schema graph of types as cards with their icons, relations as named edges and is-a links as dashed
  edges with hollow arrows, or a list; the selected type opens in the side panel: names, icon (picked from the icon
  library), title column, super type, object page, properties with kind, taxonomy and visibility, and actions.
- **Relations**, **Time events** - tables with names and decisions; relations can be added by hand, also from or to an
  abstract type, and a time event can move along is-a links to a type above or below its own.
- **Taxonomies** - the concept tree (labels, synonyms, broader concept, add and remove), the properties each taxonomy
  classifies, and per property the values found in the data: mapped ones with how they map, unmapped ones that can be
  added as a synonym of a concept or as a new concept.
- **Versions** - every version, the changes between two (added, removed, changed with the changed fields), publishing
  an archived version again.

Every tab carries its count; open suggestions of a kind can be accepted or rejected at once.

## Runtime

Signed-in users use the published ontology of a workspace they may open: its own, or the Global one assigned to it. A
workspace without one shows no objects; the ontology of another workspace is never used in its place.

- **Object search** (`/objects`) - by title or key, narrowed by type (a super type includes its subtypes, found
  objects show as their most specific type) and by taxonomy facets: one tree per taxonomy with the number of objects at
  or below each concept. A subtype titled only by its key is searched through its ancestor's title, and its facets
  count only its own objects (up to 5,000 of them). Without a term, a type or a concept lists objects by title.
- **Object page** (`/objects/<type>/<id>`) - the object under its most specific type with inherited properties,
  formatted by kind (time, amount, status chip, country flag; classified values by their concept), breadcrumbs of its
  concepts, related objects per relation as compact tables (title, a few key properties, total count), the timeline by
  day and the type's actions. Objects titled only by their key are named after what they point at (an order line
  after its product). An action runs its workflow on the server with the object as input, checked like any run.
- **Explorer** (`/objects/explore/<type>/<id>`) - the object as a graph; each relation of the selected object expands
  one step, up to a chosen limit, or "Expand all" follows every relation of it at once; the graph stops at 150 objects.
  A double click opens an object's page. The steps and card positions are kept per user, workspace and start object on
  the server and replayed through the runtime on the next visit, so access and tenant rules apply again; Reset forgets
  them.
- **Taxonomy browser** (`/taxonomies`) - a taxonomy's tree with counts and the objects in the chosen concept or below.
- **Object links** - grids can link key columns to the object page.

The client sends a workspace, a type, an id, a relation, concepts or an action, never SQL. Every statement, including
the facet counts, is built from the published model with bound values and runs through the dataset query path, so the
dataset's access list, the groups' row filters and the tenant condition apply. An object of another tenant answers like
a missing one.

## Record fields

Columns come from the datasets; **record fields** are what a workspace wants to know about its objects beyond them
(a ticket's priority, the asset it concerns, a review date) without a table or SQL. They are defined per type in the
editor (Types > a type > Record fields) and stored by Capisco in `object_field_value`, next to the object's key.

- **Kinds** - `TEXT`, `NUMBER`, `DATE`, `FLAG` (yes/no), `CHOICE` (a concept of one of the ontology's taxonomies,
  stored by code, accepted by code, label or synonym), `OBJECT` (the key of an object of a named type) and `USER` (a
  user name). Every value is checked against its kind; an object field only accepts an object the writer may see.
- **Stable keys** - a field's key is made from its label once and never changes. Publishing refuses a field that
  changes its kind, taxonomy or target type against the published version; such a field is retired and a new one
  added. A field dropped in the editor is **retired**, not removed: it is hidden from then on and its values stay.
- **Access** - per field, who sees it (`MEMBERS`: everybody who may see the object, or `BUILDERS`: the workspace's
  owners and builders and administrators) and who changes it (the same two). The object itself is always read through
  its dataset's access list, row filters and tenant condition first.
- **Inheritance** - a subtype shows the fields of its super types; values are stored under the type that declares the
  field, so an incident and its ticket view share them. A key may be used only once along an is-a chain.
- **Saving** - like every button, saving runs a workflow: the type names its save workflow ("Saved by workflow"),
  which gets `objectType`, `objectId`, `object`, `workspace` and the wanted values as `fields`, and writes them with the
  node **Set object fields** (`object.set-fields`). The values are checked before the workflow starts, and refused
  ones come back per field. Without a save workflow the fields are read-only.
- **History and audit** - every change keeps the value before and after, who made it and through which workflow
  (`object_field_change`, shown under History), and is written to the audit trail as `FIELD_CHANGE`. Writing the value
  already stored changes nothing.

![Record fields of a type in the ontology editor](images/ontology/record-fields-editor.webp)

Where the fields are used:

- **Object page** and the App Builder widget **Object fields** (`objectfields`, object type and id such as
  `${param.id}`; the title is the widget's own): values by kind (a choice by label, an object field as a link), editing and history.
  ![Editing record fields on the object page](images/ontology/record-fields-edit.webp)
- **Lists** - the page data provider `ontology.objects` (params `workspace`, `type`, `q`, `field`, `value`) returns
  `object_type`, `object_id`, `title` and one column `field.<key>` per readable field; with `field` and `value` it lists
  the objects whose field holds that value (up to 1,000 candidates, then the dataset's rules).
- **Workflows** - **Read object fields** (`object.get-fields`) returns `values` by key; the workspace event
  `object.fields-changed` (fields, new values, actor) starts subscribed workflows after every change, so rules such
  as "priority became critical" are ordinary workflows.
- **Service targets** - clocks of first response, resolution and the like run on objects; see
  [service-targets.md](service-targets.md).
- **Snippets** - `{{record.<field>}}` fills in a field of the object a conversation is about (record kind `OBJECT`),
  as the writer may see it; empty when there is none.

A run without a user (started by an event, say) writes as the workflow of its workspace: field rights do not apply and
the object is not looked up, as with any other system step.

## Navigation

"Add Objects to navigation" in the editor adds the Objects entry (`/objects`, for everyone) to the first section of the
workspace's first application, which the workspace's navigation then shows; the editor itself is no menu entry of
business applications. The menu editor offers Objects and Taxonomies as entry points too.

## Staging

The export carries each published ontology, taxonomies and is-a links included, as `ontology/<workspace key>.json`
(Global: `ontology/_global.json`), with datasets and workflows by name and the owning workspace. A workspace export
takes the ontology of that workspace along with the datasets it names; an import into a workspace puts the ontology
there; an owner's import of their workspace takes its ontology too, but never the Global one. A different model is
published as a new version, an equal one is left alone, missing datasets and whatever else would stop a publish in the
editor are named in the notes. Drafts and sampling settings stay with their installation.

The file can also be written by hand, for example by a demo pack's installer that ships it in its staging ZIP: see
[ontology-file.md](ontology-file.md) for the format.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/ontology/admin/scopes` | ontologies the user may edit |
| GET | `/api/ontology/admin/workspaces/{ws}` | draft, versions, published model |
| GET | `/api/ontology/admin/workspaces/{ws}/versions/{a}/diff/{b}` | changes between two versions |
| PUT | `/api/ontology/admin/workspaces/{ws}/draft` | save edits |
| POST | `/api/ontology/admin/workspaces/{ws}/draft/decisions` | `{kind, keys, decision}` |
| POST | `/api/ontology/admin/workspaces/{ws}/publish`, `.../versions/{n}/activate` | publish, publish again |
| POST / GET | `/api/ontology/admin/workspaces/{ws}/detections`, `/api/ontology/admin/detections/{id}` | start, poll, cancel |
| GET | `/api/ontology/admin/workspaces/{ws}/sources`, `.../workflows`, `.../classification/{type}/{column}` | editor lookups |
| GET / POST | `/api/ontology/admin/workspaces/{ws}/navigation` | the Objects menu entry |
| GET | `/api/ontology/runtime/types`, `/search`, `/facets`, `/taxonomies`, `/taxonomies/{key}` | search and browse (`concept=taxonomy:code`) |
| GET | `/api/ontology/runtime/objects/{type}/{id}`, `.../relations/{relation}` | object page, more related objects |
| POST | `/api/ontology/runtime/objects/{type}/{id}/actions/{action}` | run an action |
| GET / PUT | `/api/ontology/admin/global/assignments` | workspaces using the Global ontology (administrators) |
| GET / PUT / DELETE | `/api/ontology/runtime/explorer-layouts/{type}/{id}` | the user's explorer layout |
| GET | `/api/ontology/runtime/objects/{type}/{id}/fields`, `.../fields/history` | record fields with values, their changes |
| POST | `/api/ontology/runtime/objects/{type}/{id}/fields` | `{values}`: check, then run the save workflow (400 with `problems`) |
