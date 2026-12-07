# Widgets: Navigation

Links, menus and moving between pages.

Generated from the widget catalogue of the App Builder; do not edit by hand. How pages, queries and buttons
work: [Page queries, buttons and scripts](page-queries.md). All families: [Widgets](widgets.md).

[Breadcrumb](#breadcrumb-breadcrumb) · [Button group](#button-group-buttongroup) · [Dynamic Tabs Menu](#dynamic-tabs-menu-dynamictabs) · [Tabs](#tabs-tabs)

## Breadcrumb (`breadcrumb`)

Path bar ('Orders / Order 1001 / Shipment') linking back to App Builder pages with parameters. The last entry is the current page and never linked. Use primaryNavigation (page settings) for top navigation, contextlinks for links to related records.

Optional queryName: its first row fills ${column} in labels and params.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not used by this widget. |
| `items` | json-array | `[   {     "label": "Start"   },   {     "label": "Detail"   } ]` | JSON string: path entries in order. Entries need label or pageId. Invalid JSON = nothing shown (editor shows samples). |
| `separator` | string | `/` | Separator text between entries (default '/'). |
| `linkColor` | string |  | Link colour; empty = theme primary. |
| `activeColor` | string |  | Colour of the last (current) entry; empty = theme heading colour. |
| `fontSize` | number | `14` | String: font size in px (createNew '14'; code fallback 13). |
| `queryName` | string |  | Named page query whose first row fills ${column} placeholders. |

**Events:** emits none; listens to `named query updates (queryName)`.

**Pitfalls:**

- A label whose placeholders are all empty shows the raw template text (e.g. 'Order ${order_ref}') until the query has data.
- Links are plain hrefs (full page load), internal pages only.

Minimal example:

```json
{
  "id": "breadcrumb-1",
  "type": "breadcrumb",
  "properties": {
    "items": "[{\"label\":\"Orders\",\"pageId\":12},{\"label\":\"Order detail\"}]"
  }
}
```

## Button group (`buttongroup`)

A row of simple coloured buttons, each with optional role visibility, that only DISPATCH a DOM event (eventName, detail.action/target). It runs no workflow, server action or navigation itself - use button for that, aggrid actionButtons for row actions. Typical use: open modals ('appbuilder-open-modal' + target).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `buttons` (required) | json-array | `[   {     "id": "btn1",     "label": "Freigeben",     "action": "approve",     "bgColor": "#1c7a52",     "textColor": "#ffffff"   },   {     "id": "btn2",     "label": "Reject",     "action": "reject",     "bgColor": "#c02f2f",     "textColor": "#ffffff"   } ]` | Buttons as JSON string/array. Items without both label and id are dropped. Invalid JSON = no buttons. |
| `eventName` | string | `appbuilder-button-action` | DOM event dispatched on document per click with detail {componentId, buttonId, action, label, target}. Default 'appbuilder-button-action'. Use 'appbuilder-open-modal' (+ button target = modal id) to open a modal widget. |
| `align` | enum | `left` | Horizontal alignment. |
| `gap` | number | `8` | Gap in px; stored as string ('8'). |
| `size` | enum | `md` | Button size. |
| `fullWidth` | boolean | `false` | Stretch buttons over the full width. Stored as STRING 'true'/'false'; only 'true' (case-insensitive) or boolean true is on. |

**Events:** emits `<eventName> (document; default 'appbuilder-button-action'; detail {componentId, buttonId, action, label, target})`; listens to none.

**Pitfalls:**

- Nothing in the platform listens to the default 'appbuilder-button-action' - with the default eventName the buttons do nothing visible.
- With eventName 'appbuilder-open-modal' a button without target opens EVERY modal on the page.
- createNew sample buttons are placeholders with no listener - replace them.
- visibleRoles hides buttons only in the viewer (security must be enforced by the target action).

Minimal example:

```json
{
  "id": "buttongroup-1",
  "type": "buttongroup",
  "content": "",
  "properties": {
    "buttons": "[{\"id\": \"open-note\", \"label\": \"Add note\", \"target\": \"modal-note\"}]",
    "eventName": "appbuilder-open-modal"
  }
}
```

## Dynamic Tabs Menu (`dynamictabs`)

Legacy runtime tab bar: opens a tab per id received via a DOM event or URL parameter, runs a SQL against an external data source for it (queried by the backend directly) and publishes the first result row as the page selection (row-selected). New pages should use page parameters + a detail page (aggrid linkColumns) instead.

**Data:** a page query (property `query`), one row.

component.dataSource (datasource key) + properties.query with the literal token $tabParam (replaced by the tab's id value, quoted unless numeric). The viewer runs it as a registered statement: POST /api/appbuilder/v2/pages/<id>/run with dataSourceKey; the backend queries the source directly.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Dynamic Tabs Menu` | Label in the editor. |
| `dataSource` | string |  | Key (external database name) of the external data source the query runs against. Without it tabs open but load nothing. |
| `query` | string | `SELECT * FROM table WHERE id_field = $tabParam` | SQL containing $tabParam, e.g. SELECT * FROM orders WHERE order_id = $tabParam. |
| `tabPrefix` | string | `Tab` | Prefix for demo tabs in the editor and for tabs added with the + button. |
| `maxTabs` | number | `10` | Max open tabs (string); the oldest is closed beyond it. |
| `defaultTabTitle` | string | `New Tab` | Title fallback (the tab title is the id value in practice). |
| `rememberOpenTabs` | boolean | `true` | 'true' = persist open tabs in localStorage under tabsStorageKey. Only the exact string 'true' counts. |
| `allowCloseTabs` | boolean | `true` | 'true' = close buttons. |
| `showAddButton` | boolean | `true` | 'true' = + button (adds demo tabs). |
| `tabsStorageKey` | string | `dynamicTabs` | localStorage key. |
| `listenToEvent` | string | `openNewTab` | DOM event name that opens a tab; its detail must contain <idParameter> (and optionally <nameParameter>). |
| `idParameter` | string | `id_key` | Key of the id in event detail and URL query (URL value opens a tab on load and is removed from the URL). |
| `nameParameter` | string | `name` | Key of the display name in event detail/URL. |

**Events:** emits `row-selected (detail.data = first row of the tab's result; also sets window.capiscoSelectedRow)`; listens to `<listenToEvent> (default 'openNewTab')`.

**Pitfalls:**

- Boolean options compare to the exact string 'true'; a real boolean true is treated as off.
- Uses a datasource key, not a dataset id or named page query; placeholders other than $tabParam are not resolved.
- Nothing in the platform fires 'openNewTab' by default - an event handler or custom code must.

Minimal example:

```json
{
  "id": "order-tabs",
  "type": "dynamictabs",
  "content": "Open orders",
  "dataSource": "demo",
  "properties": {
    "query": "SELECT * FROM orders WHERE order_id = $tabParam",
    "listenToEvent": "openNewTab",
    "idParameter": "order_id",
    "nameParameter": "order_ref"
  }
}
```

## Tabs (`tabs`)

Static tab strip whose tab BODIES are HTML/text from the JSON (not other widgets). To switch between groups of widgets use container sectionTabs (see layout); dynamictabs opens tabs at runtime.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Unused by the renderer (kept empty). |
| `tabs` (required) | json-array | `[   {     "id": "tab1",     "label": "Overview",     "content": "<p>Tab 1 content</p>"   },   {     "id": "tab2",     "label": "Details",     "content": "<p>Tab 2 content</p>"   } ]` | JSON string of tabs. |
| `variant` | enum | `line` | Underline tabs or pill buttons. |
| `defaultTabId` | string |  | Id of the initially active tab ('' = first). |
| `eventName` | string | `appbuilder-tab-changed` | DOM event fired on tab click with detail {componentId, tabId, label, index} (viewer only). |
| `contentIsHtml` | boolean | `true` | 'true' (default) = sanitised HTML; 'false' = plain text with line breaks. |

**Events:** emits `<eventName> (default 'appbuilder-tab-changed') with detail {componentId, tabId, label, index}`; listens to none.

**Pitfalls:**

- Cannot host widgets - widgets placed 'under' a tabs widget are always visible. Use container.sectionTabs + component properties.sectionTab instead.
- Nothing listens to appbuilder-tab-changed by default.

Minimal example:

```json
{
  "id": "info-tabs",
  "type": "tabs",
  "content": "",
  "properties": {
    "tabs": "[{\"id\":\"a\",\"label\":\"Overview\",\"content\":\"<p>Text A</p>\"},{\"id\":\"b\",\"label\":\"Details\",\"content\":\"<p>Text B</p>\"}]"
  }
}
```
