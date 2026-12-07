# Ontology file

A workspace's ontology travels in a staging ZIP as `ontology/<workspace key>.json` (the Global ontology as
`ontology/_global.json`). Capisco writes this file on export; an installer, for example of a demo pack, can also write it
by hand and ship it in its ZIP next to the datasets it names. The staging import then publishes it as the workspace's
ontology (see [ontology.md](ontology.md)).

## File

```json
{
  "workspace": "shop",
  "ownerWorkspace": "shop",
  "model": {
    "objectTypes": [],
    "relations": [],
    "timeEvents": [],
    "taxonomies": [],
    "specializations": []
  }
}
```

- `workspace` - the key of the workspace the ontology belongs to (`_global` for the Global one). A workspace import puts
  the file into its target workspace instead.
- `ownerWorkspace` - the same key (null for Global); a workspace export uses it to pick the file up.
- `model` - the elements below. Unknown fields are ignored, so files of older and newer versions stay readable.

Datasets are named by their name (`datasetKey`), as in the dataset files of the same ZIP; they are resolved in the target
workspace (its own datasets, or Global ones assigned to it). Columns are plain column names of those datasets.

## Elements

Every element has a `status`: `ACCEPTED` reaches the runtime, `SUGGESTED` and `REJECTED` only show in the editor. A
hand-written element without a status counts as accepted. Fields marked *derived* may be left out.

**Object type** (`objectTypes`)

| Field | Meaning |
| --- | --- |
| `key` | lower-case identifier (`a-z`, digits, `_`, `-`), unique in the ontology |
| `datasetKey` | the dataset holding the objects; not set on an abstract type |
| `keyColumn` | the column that identifies an object |
| `titleColumn` | the column that names an object; left out or equal to the key, the object is named after what it points at |
| `name`, `plural` | *derived* from the key ("order_line" → "Order line", "Order lines") |
| `icon` | an icon of the icon library (`person`, `cart`, `package`, `box`, ...) |
| `abstractType` | `true` for a type without a dataset whose objects are those of its subtypes |
| `page` | optional custom object page, `/appbuilder/<id>/view?param={id}` |
| `properties` | columns shown on the object page: `column`, `label` (*derived*), `kind` (`TIME`, `AMOUNT`, `STATUS`, `COUNTRY`, `TEXT` (default), `KEY`), `visible` (default `true`), `taxonomy` (key of a taxonomy that classifies the column) |
| `actions` | buttons on the object page: `key`, `label`, `workflow` (a workflow name of the workspace), `icon` |
| `fields` | record fields stored by Capisco: `key`, `label`, `kind` (`TEXT`, `NUMBER`, `DATE`, `FLAG`, `CHOICE`, `OBJECT`, `USER`), `taxonomy` (for `CHOICE`), `targetType` (for `OBJECT`), `required`, `readers` and `editors` (`MEMBERS` (default) or `BUILDERS`), `retired`, `help`; see [Record fields](ontology.md#record-fields) |
| `fieldsWorkflow` | the workflow (by name) that saves the record fields from the object page |

**Relation** (`relations`)

| Field | Meaning |
| --- | --- |
| `sourceType`, `targetType` | type keys; either may be abstract |
| `sourceColumn` | the column of the source type's dataset that points at the target |
| `targetColumn` | the matched column of the target type; *derived*: the target's key column |
| `cardinality` | `MANY_TO_ONE` (default), `ONE_TO_ONE` or `MANY_TO_MANY` |
| `linkDatasetKey`, `linkSourceColumn`, `linkTargetColumn` | for `MANY_TO_MANY`: the link dataset and its two columns |
| `key` | *derived*: `<sourceType>_<targetType>` |
| `forwardName`, `backwardName` | *derived*: the target's name and the source's plural |

**Time event** (`timeEvents`)

| Field | Meaning |
| --- | --- |
| `key` | identifier, unique among the time events |
| `datasetKey` | the dataset whose rows are the events |
| `timeColumn` | orders the timeline |
| `objectType` | the type the events happen to; may be abstract |
| `objectColumn` | the event column that references the object |
| `targetColumn` | the object column it matches; *derived*: the type's key column |
| `titleColumn` | optional text shown per event |
| `name` | *derived* from the key |

**Taxonomy** (`taxonomies`)

| Field | Meaning |
| --- | --- |
| `key` | identifier, referenced by `properties[].taxonomy` |
| `name` | *derived* from the key |
| `concepts` | `code` (unique), `label` (*derived*: the code), `altLabels` (synonyms), `description`, `parent` (code of the broader concept) |

**Is-a link** (`specializations`)

| Field | Meaning |
| --- | --- |
| `subType`, `superType` | type keys; a type has at most one super type |
| `key` | *derived*: `<subType>_is_<superType>` |

## Example

A shop with customers, orders and their events, and a region taxonomy that classifies customers by country:

```json
{
  "workspace": "shop",
  "ownerWorkspace": "shop",
  "model": {
    "objectTypes": [
      {"key": "customer", "datasetKey": "Customers", "keyColumn": "id", "titleColumn": "name", "icon": "person",
       "properties": [{"column": "name"}, {"column": "country", "kind": "COUNTRY", "taxonomy": "region"}]},
      {"key": "order", "datasetKey": "Orders", "keyColumn": "id", "titleColumn": "order_number", "icon": "cart",
       "properties": [{"column": "total", "kind": "AMOUNT"}, {"column": "status", "kind": "STATUS"}]}
    ],
    "relations": [
      {"sourceType": "order", "targetType": "customer", "sourceColumn": "customer_id"}
    ],
    "timeEvents": [
      {"key": "order_events", "datasetKey": "Order events", "timeColumn": "occurred_at", "objectType": "order",
       "objectColumn": "order_id", "titleColumn": "event_type"}
    ],
    "taxonomies": [
      {"key": "region", "concepts": [{"code": "EU", "label": "Europe"}, {"code": "NL", "label": "Netherlands", "parent": "EU"}]}
    ]
  }
}
```

## Import

The file is imported after the datasets and workspaces of the same ZIP. A model equal to the published one is left
alone; a different one is published as a new version (the previous one is archived). Whatever would stop a publish in
the editor (a missing dataset or column, an unaccepted taxonomy behind a property, an is-a cycle) is listed in the
import's notes, so an installer can show it; the model is published all the same, and the runtime leaves out what it
cannot read. Open the editor to fix and publish again.
