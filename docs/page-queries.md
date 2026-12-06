# Page queries, buttons and scripts

## Page parameters in SQL

`${param.x}` is filled by the server with an escaped value. Inside quotes (`'${param.x}'`) it is always text. A bare
`${param.x}` follows the parameter's declared type, page setting `paramTypes`:

| Declared | Bare `${param.x}` with `14911` | With `14911 OR 1=1` |
|---|---|---|
| `text` | `'14911'` | `'14911 OR 1=1'` |
| `number` | `14911` | refused: "must be a number" |
| not declared | `14911` (digits alone become a number) | `'14911 OR 1=1'` |

Declare a parameter whose values are codes made of digits (customer or invoice numbers stored as text) as `text`,
otherwise `customer_id = ${param.customer_id}` compares text with a number. The builder declares types in the Data
panel under "Page parameters"; the layout keeps them as `"settings": {"paramTypes": "{\"customer_id\":\"text\"}"}`.

## Time zone of page SQL

Every connection to a data source runs in the time zone `APP_DATASOURCE_SESSION_TIME_ZONE` (default `UTC`) for
PostgreSQL, MySQL/MariaDB and H2, so `date_trunc`, `::date` and `now()` give the same days on every server. `jvm`
keeps the driver's default (the server's zone). Other engines keep their own session setting.

## Data provider queries that need input

A provider query whose required parameter resolves to nothing (an empty input, filter or page parameter) is not
sent and shows no error: grids and key-value panels say "Needs input" with the missing fields, other widgets stay
empty. The query notes the provider's required parameters when the builder chooses it (`requiredParams`); older
queries ask the provider catalogue once. A failing provider query shows its error text in a grid as in every other
widget.

## Buttons start workflows

A button runs a workflow. Grid action buttons offer only Workflow as action type: HTTP calls, data writes and
key/value writes belong into workflow nodes, where they get approvals, retries, the audit trail and the run's
rights. Existing buttons of the retired types `http`, `write` and `kv` keep running and are marked in the editor;
after an approval their templates get `${param.x}` and `${filter.x}` of the request, like a workflow button's input.

## Script nodes

A script reads the run's variables as `input`, for example `input.amount` or `input.<node id>.rows` for a step's
result. It answers with `return { ... }` or by setting fields on `output`; each key becomes a run variable. A
returned value that is not an object becomes `result`.
