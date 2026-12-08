# Widgets: Input

Forms, filters and controls whose actions run workflows.

Generated from the widget catalogue of the App Builder; do not edit by hand. How pages, queries and buttons
work: [Page queries, buttons and scripts](page-queries.md). All families: [Widgets](widgets.md).

[Button](#button-button) · [Checkbox](#checkbox-checkbox) · [Date picker](#date-picker-datepicker) · [Dropdown](#dropdown-select) · [File picker](#file-picker-filepicker) · [Filter bar](#filter-bar-filterbar) · [Form](#form-form) · [Multi-select](#multi-select-multiselect) · [Parameter form](#parameter-form-parameterform) · [Radio group](#radio-group-radiogroup) · [Rating](#rating-rating) · [Slider](#slider-slider) · [Text area](#text-area-textarea) · [Text field](#text-field-input) · [Toggle](#toggle-switch) · [Workflow form](#workflow-form-formbuilder)

## Button (`button`)

A single action button with five modes evaluated in this order on click: events.onClick handlers -> serverAction (registered, server-validated page action; ends) -> setParams -> refreshQueries -> navigateTo (ends) -> mainAction workflow (+ optional subActions dropdown); use button for ONE action that is not tied to grid rows or that needs server actions, page parameters or navigation, buttongroup only for several plain buttons that fire a DOM event (e.g. open a modal), and aggrid actionButtons for actions on the selected grid row(s) (workflow/http/write/kv, request dialogs, four-eyes approvals).

No query. Inputs at click time: window.capiscoSelectedRow(s) (mainAction), ${input.x}/${param.x}/${filter.x} (serverActionParams, setParams), {{...}} bindings in all properties (resolved at render), {{row.x}} inside repeated containers.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` (required) | string | `New button` | Button text (fallback 'Button'). Plain text - it is auto-registered for page translation; a 't:key' text is resolved in the viewer's language. {{...}} bindings are resolved. |
| `style` | json-object | `{"variant": "ghost", "backgroundColor": "transparent", "hoverBackgroundColor": "var(--apb-hover, rgba(127,127,127,0.12))", "textColor": "var(--apb-text, #4a5058)", "borderColor": "var(--apb-border, #e8e9ec)", "iconPosition": "left", "size": "md", "borderRadius": "var(--apb-radius)"}` | Visual configuration. |
| `mainAction` | json-object | `{"requiresSelection": false, "allowMultiSelect": false, "dataVariable": "capiscoSelectedRow", "inputVariableName": "selectedRow"}` | Workflow run on click (the LAST step of the click order, see pitfalls). Without workflowName/workflowId the click ends in an error toast 'No workflow selected' unless another mode returned earlier. Texts in additionalPayload and the defaults of requestFields may name page parameters (${param.x}), resolved at click time. |
| `subActions` | json-array | `[]` | Extra workflow actions in a dropdown (chevron next to the button). Each item has the same fields as mainAction plus id/label/icon; missing selection fields inherit from mainAction. |
| `dropdownBehavior` | enum | `menu` | Only with subActions. 'menu': if mainAction has no workflow the main click opens the menu, otherwise it runs mainAction; 'split': the main click runs mainAction, the chevron opens the menu. |
| `variant` | enum | `ghost` | Legacy top-level variant, used only when properties.style.variant is missing. Prefer style.variant. |
| `serverAction` | string |  | MODE 1 - registered server page action id (pattern a.b, e.g. 'jobs.start', 'jobs.register', 'jobs.set-enabled', 'jobs.preflight', 'connector.<name>.<operation>', 'tenantconfig.request'). POST /api/page-actions/{id}/execute {pageId, params}. The server only accepts actions declared by a button on the PUBLISHED page (editors also in draft) and checks params and the action's own rights. When set, this mode runs and the click ends there (setParams/navigateTo/mainAction are skipped). |
| `serverActionParams` | json-object | `{}` | Params of the server action: JSON object (string or object). Each string value is resolved at click time AFTER parsing with ${input.x}, ${param.x}, ${filter.x}, ${user.x}, ${field} (field of the repeated-container row only) and {{...}}; object values are sent as JSON text, null/empty values are dropped. Invalid JSON -> error at the button, nothing sent. |
| `resultParam` | string |  | Page parameter that receives result[resultField] after success (URL ?name=value, ${param.name}, {{params.name}}; re-runs dependent queries). Cleared on failure; an empty result field removes it. |
| `resultField` | string |  | Field of the server action answer written to resultParam. Default: the FIRST key of the answer. |
| `resultVariable` | string |  | Identifier ([A-Za-z][A-Za-z0-9_]{0,79}); the WHOLE server action answer is stored as Builder variable {{vars.<name>}} / {{variables.<name>}}; deleted on failure. (mainAction.resultVariable is the workflow equivalent.) |
| `confirmText` | string |  | Server action only: confirmation question; dialog titled and confirmed with the button text. 't:key' allowed. Empty = no confirmation. |
| `confirmDanger` | boolean | `false` | Server action only: render the confirmation as dangerous (boolean true only; not in the panel). |
| `successText` | string |  | Server action only: success toast text ('t:key' allowed). Default 'Done.'. |
| `silent` | boolean | `false` | Server action only: no success toast (true or 'true'). Errors are always shown (toast + red text under the button until the next attempt). |
| `autoIdempotencyKey` | boolean | `false` | Server action only: add a fresh random 'idempotencyKey' param per click unless serverActionParams already sets one (true or 'true'). |
| `setParams` | json-object |  | MODE 2 - write page parameters without leaving the page: JSON object {param: value} (string or object). Values may use {{row.x}} and ${...} placeholders (resolved with the repeated-container row). Empty value removes the parameter. Max 200 chars per value; names [A-Za-z][A-Za-z0-9_-]{0,39}. |
| `refreshQueries` | boolean | `false` | MODE 3 - re-run all page queries (force). true or 'true'. With a mainAction workflow the queries re-run after the run finished; if no navigateTo and no workflow, the click ends after the refresh. |
| `navigateTo` | string |  | MODE 4 - go to a page: a numeric page id (-> /appbuilder/<id>/view) or an application path starting with '/'. Anything else is refused ('Invalid page target'). The click ends after navigating. |
| `navigateParams` | json-object |  | Query parameters for navigateTo: JSON object. Only {{...}} bindings are resolved (e.g. {{row.order_id}}, {{selection.order_id}}, {{params.x}}); ${...} is NOT. Empty values and invalid names are dropped. |
| `navigateOpenIn` | string |  | 'window': navigateTo opens the page in a window over the current page (iframe route /appbuilder/{id}/window); the current page stays. Inside a window the page simply changes. Empty = normal navigation. |
| `enabledWhen` | binding |  | Binding; while it resolves falsy ('', 0, false, 'false', 'null', 'undefined') the button stays visible but disabled. E.g. '{{vars.jobParamsValid}}' or '{{params.operationCheck}}'. |
| `align` | enum |  | Position in its tile: '' (left), 'center', 'right'. |
| `events` | json-object | `{}` | Component-level event handlers. Supported events on button: onClick (fired FIRST on every click, awaited, before the button's own mode) and onDoubleClick. Handlers run sequentially by 'order'; a failing handler stops the chain but NOT the button's own action. |
| `minHeight` | number |  | Builder sizing hint set by createNew (48). Leave as is. |
| `minWidth` | number |  | Builder sizing hint set by createNew (160). Leave as is. |
| `height` | string |  | Builder sizing hint, createNew 'auto'. |
| `width` | string |  | Builder sizing hint, createNew 'fit-content'. |
| `resizable` | boolean |  | Builder sizing hint, createNew true. |

**Events:** emits `events.onClick / events.onDoubleClick handlers (configured on the component)`, `page-param-changed (setParams, resultParam) - dependent ${param.x} queries re-run`, `Builder variable set: resultVariable / mainAction.resultVariable`, `page queries re-run after every successful serverAction and with refreshQueries`, `appbuilder-data-changed (detail {source: component id}) after a workflow run finished - grids on the page reload`; listens to none.

**Pitfalls:**

- A button whose only job is events.onClick handlers or setParams still falls through to mainAction and shows the error toast 'No workflow selected'. Add refreshQueries: true (ends the click after a reload) or give it a workflow/navigateTo.
- serverAction wins over everything else: setParams, navigateTo and mainAction are ignored when serverAction is set.
- serverActionParams ${field} placeholders read the repeated-container row, NOT the selected grid row - use {{selection.order_id}} for the grid selection.
- navigateParams resolves only {{...}} (no ${param.x}); setParams/serverActionParams resolve both.
- Server actions are refused unless the PUBLISHED page declares them on a button - publish after adding the button.
- content and subActions[].label are NOT run through 't:' resolution; confirmText/successText (server action) and mainAction.successText are.
- When enabling allowMultiSelect also set dataVariable 'capiscoSelectedRows' and inputVariableName 'selectedRows' - createNew stores 'capiscoSelectedRow', which then gets wrapped as a one-element array.
- Event handlers live at component level ('events'), not in properties; eventName must equal the map key.
- Nothing runs in Builder edit mode.

Minimal example:

```json
{
  "id": "button-1",
  "type": "button",
  "content": "Close order",
  "properties": {
    "style": {
      "variant": "primary"
    },
    "mainAction": {
      "workflowName": "order_close",
      "requiresSelection": true,
      "dataVariable": "capiscoSelectedRow",
      "inputVariableName": "selectedRow"
    }
  }
}
```

## Checkbox (`checkbox`)

Single yes/no checkbox (e.g. 'notify customer') publishing true/false, 1/0 or custom texts as ${input.<stateName>}. Use switch for an on/off toggle look.

Output: ${input.<stateName>}.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Checkbox` | Text next to the box. 't:key' allowed. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `valueFormat` | enum | `boolean` | Published value: 'boolean' = true/false, 'number' = 1/0, 'text' = trueValue/falseValue. |
| `defaultValue` | boolean | `false` | Initially checked when true or 'true'. |
| `required` | boolean | `false` | Must be checked: shows * and an error once touched and unchecked. Boolean or 'true'. Blocks nothing. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |
| `trueValue` | string | `true` | Published when checked and valueFormat='text' (fallback 'true'). |
| `falseValue` | string | `false` | Published when unchecked and valueFormat='text' (fallback 'false'). |
| `resetKey` | binding |  | Binding; when its value changes the box resets to defaultValue. |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`; listens to none.

**Pitfalls:**

- With valueFormat 'boolean', ${input.x} becomes 'true'/'false' text in SQL (quoted).
- An empty trueValue/falseValue string is published as '' (the fallback applies only when the key is absent).

Minimal example:

```json
{
  "id": "checkbox-1",
  "type": "checkbox",
  "content": "",
  "properties": {
    "label": "Notify customer",
    "stateName": "notifyCustomer"
  }
}
```

## Date picker (`datepicker`)

Date / date-time / time / month field publishing an ISO-like string as ${input.<stateName>}. For a global date filter on lists use a filterbar filter with type 'date' instead.

Output: ${input.<stateName>}.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Date` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `mode` | enum | `date` | Native input type. Published string formats: date 'YYYY-MM-DD', datetime 'YYYY-MM-DDTHH:mm' (local, no zone), time 'HH:mm', month 'YYYY-MM'. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `defaultValue` | string |  | Initial value in the mode's format, or the keywords 'today' / 'now' (converted to the mode's format in the browser's local time). ${...}/{{...}} resolved first. |
| `required` | boolean | `false` | Shows a red * and an inline error after the user touched the control and left it empty. Boolean; the string 'true' is also accepted. It does NOT block anything else on the page (no form submit exists) - a button reading ${input.x} still runs with an empty value. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |
| `min` | string |  | Earliest allowed value in the mode's format (HTML min). |
| `max` | string |  | Latest allowed value in the mode's format (HTML max). |
| `readOnly` | boolean | `false` | Read-only control. Boolean true or string 'true'. |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`; listens to none.

**Pitfalls:**

- 'datetime' values are browser-local wall clock without zone - convert explicitly server side.
- 'today'/'now' are resolved once when the default is (re)applied, not live.
- Changing the value does NOT re-run page queries that use ${input.x} unless that named query sets autoRunOnInput: true (optional inputDebounceMs, inputMinChars) in layout.queries; otherwise re-run them with a button (refreshQueries) or another trigger.

Minimal example:

```json
{
  "id": "datepicker-1",
  "type": "datepicker",
  "content": "",
  "properties": {
    "label": "Follow-up date",
    "stateName": "followUpDate"
  }
}
```

## Dropdown (`select`)

Single choice (dropdown or button row) that publishes the chosen value as ${input.<stateName>} and optionally as a page parameter (pageParam). Use it for a value other widgets/actions read (e.g. a decision or a status to set); use filterbar for global list filters (${filter.x}), multiselect/radiogroup for multiple/visible-at-once choices.

1) optionsQuery (named page query, only if it exists on the page) 2) properties.options JSON. No query is required.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Select` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `options` | json-array | `[{"label":"Option A","value":"a"},{"label":"Option B","value":"b"}]` | Static options (JSON string or array). Used when optionsQuery is empty or that query does not exist on the page. createNew puts two sample options here - replace them or set '[]' when using optionsQuery. |
| `optionsQuery` | string |  | Name of a named page query (layout.queries[].name) whose rows become the options. Used only when that query exists on the page; otherwise properties.options is used. Rows may also carry 'icon' and 'tone' columns (buttons mode). |
| `labelField` | string | `label` | Column of optionsQuery rows used as text (fallback: the value column). Default 'label'. |
| `valueField` | string | `value` | Column of optionsQuery rows used as value (fallback: the label column). Default 'value'. |
| `defaultValue` | string |  | Initial value; ${...}/{{...}} resolved. If pageParam is set and the URL already carries it, the URL value wins. |
| `required` | boolean | `false` | Shows a red * and an inline error after the user touched the control and left it empty. Boolean; the string 'true' is also accepted. It does NOT block anything else on the page (no form submit exists) - a button reading ${input.x} still runs with an empty value. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |
| `displayMode` | enum | `dropdown` | 'dropdown' = native <select> with an empty first entry; 'buttons' = a row of toggle buttons (aria-pressed), supports option icon/tone. Clicking the active button again clears it unless required. |
| `buttonSize` | enum | `standard` | displayMode 'buttons': 'compact' = lower, tighter buttons with 12px type (icon kept) - for header action rows. |
| `labelPosition` | enum | `above` | Where properties.label goes: 'above' (default), 'inline' = a small muted prefix on the same line as the buttons/dropdown, 'hidden' = not shown but still the accessible name of the group/select. |
| `overflow` | enum | `wrap` | displayMode 'buttons': 'wrap' (default) wraps onto more lines; 'menu' keeps ONE line - buttons that do not fit (measured, follows the width) move into a trailing 'More' menu button with a count (menuitemradio items, arrow keys, Escape). The selected option always stays on the line. |
| `maxVisible` | number |  | overflow 'menu': at most this many buttons on the line even when more would fit (empty = as many as fit). |
| `placeholder` | string |  | Text of the empty first entry (dropdown); default '--'. 't:key' allowed. |
| `pageParam` | string |  | Optional page parameter name (letters/digits/_/-, max 40). The choice is also written to the URL as ?<pageParam>=value (usable as ${param.x} / {{params.x}}), the URL value wins on load, and the select follows external changes of that parameter (page-param-changed). |
| `selectFirst` | boolean | `false` | When nothing is chosen and options are loaded, choose the first option automatically. Boolean or 'true'. |
| `resetKey` | binding |  | Binding such as '{{params.orderId}}'; when it changes the value resets to defaultValue (even over a URL value) and the page param is rewritten. |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`, `page-param-changed (only with pageParam; the URL query is updated via replaceState)`; listens to `page-param-changed (only with pageParam)`.

**Pitfalls:**

- optionsQuery is ignored when no named query with that name exists on the page - the static options (createNew samples 'Option A/B') then show. Set options to '[]' when using a query.
- In displayMode 'buttons' a value that is no longer among the options is cleared automatically (after the query finished); the dropdown keeps it.
- Changing the value does NOT re-run page queries that use ${input.x} unless that named query sets autoRunOnInput: true (optional inputDebounceMs, inputMinChars) in layout.queries; otherwise re-run them with a button (refreshQueries) or another trigger. pageParam is the exception: queries using ${param.<pageParam>} re-run automatically.
- icon and tone render only in displayMode 'buttons'.

Minimal example:

```json
{
  "id": "select-1",
  "type": "select",
  "content": "",
  "properties": {
    "label": "Status",
    "stateName": "newStatus",
    "options": "[{\"label\": \"Open\", \"value\": \"OPEN\"}, {\"label\": \"In review\", \"value\": \"IN_REVIEW\"}, {\"label\": \"Closed\", \"value\": \"CLOSED\"}]"
  }
}
```

## File picker (`filepicker`)

File chooser WITHOUT upload: publishes the chosen file NAMES as ${input.<stateName>} and keeps the File objects in window.appBuilderInputFiles[stateName]. Only useful together with custom code/actions that read those File objects; no built-in widget uploads them.

Output: ${input.<stateName>} = string[] of file names; File objects in window.appBuilderInputFiles.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `File` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `buttonLabel` | string |  | Text of the choose button. 't:key' allowed. Empty = 'Choose file' / 'Choose files'. |
| `accept` | string |  | HTML accept filter, e.g. '.pdf,.csv,image/*'. Empty = any. |
| `multiple` | boolean | `false` | Allow several files. Boolean or 'true'. |
| `maxFiles` | number | `0` | Maximum number of files; '0' = unlimited. A larger pick is rejected with an error (previous selection kept). |
| `maxSizeMb` | number | `0` | Maximum size per file in MB; '0' = unlimited. A too large file rejects the whole pick. |
| `required` | boolean | `false` | Shows a red * and an inline error after the user touched the control and left it empty. Boolean; the string 'true' is also accepted. It does NOT block anything else on the page (no form submit exists) - a button reading ${input.x} still runs with an empty value. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |

**Events:** emits `appbuilder-input-changed (detail {componentId, name, value: fileNames[], files: File[]}) - on every pick or clear (NOT on mount)`; listens to none.

**Pitfalls:**

- No upload happens - serverAction params and workflows only see the file names.
- Nothing is published before the first pick, so ${input.x} is empty until then.

Minimal example:

```json
{
  "id": "filepicker-1",
  "type": "filepicker",
  "content": "",
  "properties": {
    "label": "Evidence",
    "stateName": "evidenceFiles"
  }
}
```

## Filter bar (`filterbar`)

Global page filter bar (Grafana pattern): publishes values as ${filter.<name>} in window.appBuilderPageFilters and fires appbuilder-filters-changed so every query using ${filter.x} re-runs. Use it for list/dashboard filters shared by several widgets; use select/input for values consumed by actions; displayMode 'table' only re-hosts one aggrid's built-in filters.

Output: ${filter.<name>} (window.appBuilderPageFilters). Options: static, optionsSource 'tenants', or optionsQuery = a named page query (rows -> options).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Only displayMode 'table': heading above the hosted table filters ('t:key'). Ignored in the other modes. |
| `filters` (required) | json-array | `[]` | Filter definitions (JSON string). Ignored in displayMode 'table'. |
| `displayMode` | enum | `fields` | 'fields' = framed bar, selects apply immediately, text/number/date need the Apply button; 'pills' = selects as pill buttons (Apply button only if non-select filters exist); 'search' = only the first text filter as one search box applied while typing (200 ms debounce); 'table' = host that moves an aggrid's own filters/saved views here (see targetComponentId). |
| `applyLabel` | string |  | Apply button text ('t:key'). Default 'Apply'. |
| `align` | enum | `right` | search mode only: position of the search box (anything but 'left' = right). Not in the panel. |
| `targetComponentId` | string |  | table mode only: component id of the aggrid whose filters are shown here. Exactly one host per table. |
| `visibleFilterCount` | number | `6` | table mode only: visible filter chips 1..24 (string or number). |
| `actionButtons` | enum | `auto` | auto = Apply and Reset are hidden when every field is a select (selects apply on change); always = the previous behaviour (Apply for dropdowns, Reset once a value is set). |

**Events:** emits `appbuilder-filters-changed (document; detail = all values of this bar) - on apply, on select change, on search typing, and on page open when defaults differ`; listens to `appbuilder-filters-reset (viewer clears filters on page enter/leave; the bar re-applies its defaults)`.

**Pitfalls:**

- Each apply REPLACES window.appBuilderPageFilters with this bar's values only (page cross-filters cf.* are kept) - two filterbars on one page overwrite each other's filters.
- An unset filter is '' in queries: write optional conditions as (NULLIF('${filter.x}','') IS NULL OR col = '${filter.x}'); for numbers use COALESCE(NULLIF('${filter.x}','')::int, 0) - a CAST of '' fails even behind OR.
- Text/number/date values only take effect after Apply (search mode excepted).
- Defaults are re-applied on every page open; a value the user chose is not remembered across pages (use urlParam for links).
- displayMode 'table' ignores 'filters' and needs targetComponentId of exactly one aggrid on the page.

Minimal example:

```json
{
  "id": "filterbar-1",
  "type": "filterbar",
  "content": "",
  "properties": {
    "filters": "[{\"name\": \"status\", \"label\": \"Status\", \"type\": \"select\", \"options\": [{\"value\": \"OPEN\", \"label\": \"Open\"}, {\"value\": \"CLOSED\", \"label\": \"Closed\"}]}]"
  }
}
```

## Form (`form`)

Direct dataset write form: renders 'fields' and on submit does INSERT/UPDATE via POST /api/datasets/{dataset}/write (local datasets only, subject to dataset write approval policies). Use form for simple CRUD on a local table; use formbuilder ('Workflow form') when the submit must run a workflow (business rules, audit, revision checks); use parameterform only to collect typed job parameters for a button.

Reads no query. Prefill: 1) value of the selected row (window[listenTo], default capiscoSelectedRow) 2) field defaultValue. Re-prefills on row-selected without overwriting typed values.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `New form` | Form title above the fields ('t:key' allowed). Empty = no title. |
| `operation` | enum | `INSERT` | INSERT creates a row (form clears after success); UPDATE changes rows WHERE whereField = selected row's value. |
| `table` (required) | string |  | Target table name in that dataset. |
| `fields` (required) | json-array | `[]` | Field definitions (JSON string). Invalid JSON = no fields. |
| `dataset` (required) | string |  | Dataset id (as string) of the WRITE target; only local-* datasets are writable (backend DatasetWriteService). Not set by createNew. |
| `whereField` | string |  | UPDATE only: key column; its value is taken from the selected row (window[listenTo]). Missing -> 'UPDATE needs a selection with a WHERE field.' |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the row used for prefill and the UPDATE key. Not in the panel. |
| `submitLabel` | string |  | Submit button text ('t:key' allowed). Default 'Save'. |

**Events:** emits `appbuilder-data-changed (document; detail {table}) after a successful write - queries re-run`; listens to `row-selected (prefill)`.

**Pitfalls:**

- dataset is a TOP-LEVEL component key (not in properties) and createNew does not set it - without dataset and table submit fails with 'not configured completely'.
- Only local-* datasets are writable; a dataset with a write approval policy answers 403.
- Empty fields are not sent (an UPDATE cannot clear a column to '').
- Field prefill keeps already typed values (initial values are merged under existing draft values).
- type 'select' is not supported here (renders a text field) - use formbuilder for choices.

Minimal example:

```json
{
  "id": "form-1",
  "type": "form",
  "content": "New contact request",
  "dataset": "5",
  "properties": {
    "operation": "INSERT",
    "table": "contact_requests",
    "fields": "[{\"name\": \"customer_id\", \"label\": \"Customer\", \"type\": \"text\", \"required\": true}, {\"name\": \"reason\", \"label\": \"Reason\", \"type\": \"textarea\"}]"
  }
}
```

## Multi-select (`multiselect`)

Multiple choice; publishes an array of strings as ${input.<stateName>}. Use select for one value, filterbar for global list filters.

1) optionsQuery (named page query, only if it exists on the page) 2) properties.options JSON. No query is required.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Multi-select` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `displayMode` | enum | `list` | 'list' = native <select multiple>; 'checkboxes' = scrollable checkbox list (max ~180px high). |
| `size` | number | `4` | Visible rows of the 'list' mode. Stored as string ('4'); not > 0 falls back to 4. |
| `options` | json-array | `[{"label":"Option A","value":"a"},{"label":"Option B","value":"b"}]` | Static options (JSON). Used when optionsQuery is empty or not present on the page. |
| `optionsQuery` | string |  | Name of a named page query (layout.queries[].name) whose rows become the options. Used only when that query exists on the page; otherwise properties.options is used. |
| `labelField` | string | `label` | Column used as text for optionsQuery rows (default 'label'). |
| `valueField` | string | `value` | Column used as value for optionsQuery rows (default 'value'). |
| `defaultValue` | string |  | Initially selected values as a comma-separated string, e.g. 'OPEN,IN_REVIEW'; ${...}/{{...}} resolved. |
| `required` | boolean | `false` | Shows a red * and an inline error after the user touched the control and left it empty. Boolean; the string 'true' is also accepted. It does NOT block anything else on the page (no form submit exists) - a button reading ${input.x} still runs with an empty value. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`, `value is a string[]`; listens to none.

**Pitfalls:**

- ${input.x} turns the array into 'a,b' (comma-joined, no spaces). In SQL it is inserted as ONE quoted literal 'a,b', not as an IN list - split it in SQL (e.g. a string-contains/position check) or pass it to a server action.
- No resetKey/pageParam/selectFirst (those exist only on select).
- Changing the value does NOT re-run page queries that use ${input.x} unless that named query sets autoRunOnInput: true (optional inputDebounceMs, inputMinChars) in layout.queries; otherwise re-run them with a button (refreshQueries) or another trigger.

Minimal example:

```json
{
  "id": "multiselect-1",
  "type": "multiselect",
  "content": "",
  "properties": {
    "label": "Customer countries",
    "stateName": "countries",
    "options": "[{\"label\": \"United States\", \"value\": \"US\"}, {\"label\": \"France\", \"value\": \"FR\"}, {\"label\": \"Japan\", \"value\": \"JP\"}]"
  }
}
```

## Parameter form (`parameterform`)

Input-only form for DECLARED typed parameters (e.g. job params): validates them and publishes a JSON object as ${input.<stateName>} plus {{vars.<stateName>Valid}}, but starts nothing: pair it with a button (serverAction e.g. 'jobs.start', enabledWhen on the Valid variable). Use formbuilder when the input should go to a workflow, form for table writes.

1) queryName + page param selectionParam -> exactly one matching row -> its schemaField 2) static properties.schema when queryName is empty.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered (the caption is properties.label). Keep empty. |
| `mode` | enum | `values` | 'values' = typed inputs for the declared parameters, output = JSON object of values; 'schema' = editor for the parameter declarations, output = JSON array of definitions. |
| `stateName` | string | `jobParams` | Output name ([A-Za-z][A-Za-z0-9_]{0,64}; invalid -> 'parameters_<componentId>'). Output JSON string as ${input.<stateName>}; validity as Builder variable {{vars.<stateName>Valid}} (true/false). |
| `queryName` | string |  | Named page query that provides the parameter declarations per row. Empty = static properties.schema. |
| `schema` | json-array | `[]` | Static parameter declarations (JSON string) used when queryName is empty. Max 30 entries / 8000 chars; invalid -> 'schemaInvalid' notice and no output. |
| `schemaField` | string | `parameterSchema` | Column of the query row holding the declarations (JSON string or array). Default 'parameterSchema'. |
| `selectionParam` | string | `jobId` | Page parameter whose value selects the row (default 'jobId'). |
| `idField` | string | `jobId` | Row column compared with the selection parameter (default 'jobId'); exactly one row must match. |
| `revisionField` | string | `revision` | Row column with a positive safe integer revision (default 'revision'); otherwise the form is locked. A revision change resets the inputs. |
| `label` | string |  | Caption ('t:key' allowed). |
| `enabledField` | string |  | Optional boolean row column; unless exactly true the form is locked ('disabled'). |
| `canRunField` | string |  | Optional boolean row column; unless exactly true the form is locked ('denied'). |
| `resetKey` | binding |  | Optional binding (not in the panel); a change resets drafts. |

**Events:** emits `appbuilder-input-changed (detail {componentId, name, value: JSON string or ''})`, `Builder variable <stateName>Valid (true/false)`; listens to `page parameters and the named query (re-evaluates automatically)`.

**Pitfalls:**

- The output is EMPTY ('') whenever anything is invalid, loading, missing or locked - gate the consuming button with enabledWhen '{{vars.jobParamsValid}}'.
- With queryName: page param selectionParam must select exactly one row and revisionField must be a positive integer, otherwise the form shows 'select job' and publishes nothing.
- Each declaration needs an explicit boolean 'required' or the whole schema is rejected.
- Optional empty values are omitted from the output object; numbers/booleans are typed in the JSON.
- Nothing is published in Builder edit mode.

Minimal example:

```json
{
  "id": "parameterform-1",
  "type": "parameterform",
  "content": "",
  "properties": {
    "mode": "values",
    "stateName": "jobParams",
    "label": "Job parameters",
    "schema": "[{\"name\": \"lookback_days\", \"label\": \"Lookback days\", \"type\": \"integer\", \"required\": true, \"defaultValue\": \"30\"}]"
  }
}
```

## Radio group (`radiogroup`)

One choice from a few always-visible options (radio buttons), published as ${input.<stateName>}. Use select (dropdown/buttons) for longer lists or when a page parameter is needed.

1) optionsQuery (named page query, only if it exists on the page) 2) properties.options JSON. No query is required.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Radio group` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `orientation` | enum | `vertical` | Layout of the radio buttons. |
| `options` | json-array | `[{"label":"Option A","value":"a"},{"label":"Option B","value":"b"}]` | Static options (JSON). Used when optionsQuery is empty or not present on the page. |
| `optionsQuery` | string |  | Name of a named page query (layout.queries[].name) whose rows become the options. Used only when that query exists on the page; otherwise properties.options is used. |
| `labelField` | string | `label` | Column used as text (default 'label'). |
| `valueField` | string | `value` | Column used as value (default 'value'). |
| `defaultValue` | string |  | Initially selected value; ${...}/{{...}} resolved. |
| `required` | boolean | `false` | Shows a red * and an inline error after the user touched the control and left it empty. Boolean; the string 'true' is also accepted. It does NOT block anything else on the page (no form submit exists) - a button reading ${input.x} still runs with an empty value. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`; listens to none.

**Pitfalls:**

- optionsQuery is ignored when that named query does not exist - the createNew sample options then show.
- No resetKey: the choice survives a selection change.
- Changing the value does NOT re-run page queries that use ${input.x} unless that named query sets autoRunOnInput: true (optional inputDebounceMs, inputMinChars) in layout.queries; otherwise re-run them with a button (refreshQueries) or another trigger.

Minimal example:

```json
{
  "id": "radiogroup-1",
  "type": "radiogroup",
  "content": "",
  "properties": {
    "label": "Outcome",
    "stateName": "outcome",
    "options": "[{\"label\": \"Rejected\", \"value\": \"REJECTED\"}, {\"label\": \"Approved\", \"value\": \"APPROVED\"}]"
  }
}
```

## Rating (`rating`)

Star rating (1..maxRating) publishing a number as ${input.<stateName>} (0 = none), e.g. reviewer confidence. Use slider for wider numeric ranges.

Output: ${input.<stateName>} (number).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Rating` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `maxRating` | number | `5` | Number of stars, clamped 1..20. Stored as string ('5'). |
| `starSize` | number | `22` | Star size in px, minimum 12. Stored as string ('22'). |
| `color` | string | `#a2670f` | CSS colour of filled stars (fallback '#a2670f'). |
| `defaultValue` | number | `0` | Initial rating (string, resolved, then Number()); non-numeric -> 0. |
| `required` | boolean | `false` | 0 stars is invalid once touched (error shown); clicking the active star again does not clear when required. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |
| `showValue` | boolean | `false` | Shows the numeric value next to the stars. Boolean or 'true'. |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`; listens to none.

**Pitfalls:**

- Clicking the selected star again resets to 0 unless required.

Minimal example:

```json
{
  "id": "rating-1",
  "type": "rating",
  "content": "",
  "properties": {
    "label": "Confidence",
    "stateName": "confidence"
  }
}
```

## Slider (`slider`)

Numeric range slider (e.g. a price threshold) publishing a number as ${input.<stateName>}. Use input type 'number' for exact free entry.

Output: ${input.<stateName>} (number).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Slider` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `min` | number | `0` | Lower bound; stored as string ('0'); non-numeric -> 0. |
| `max` | number | `100` | Upper bound; stored as string ('100'); non-numeric -> 100. |
| `step` | number | `1` | Step; stored as string ('1'); non-numeric or 0 -> 1. |
| `defaultValue` | number | `0` | Initial value (string, ${...}/{{...}} resolved, then Number()). Non-numeric -> min. |
| `showValue` | boolean | `true` | Shows the current value (with unit) top right. On unless false or 'false'. |
| `required` | boolean | `false` | Only shows a red * next to the label; a slider always has a value. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |
| `showTicks` | boolean | `false` | Shows min and max under the track. Boolean or 'true'. |
| `unit` | string |  | Unit text after the shown value, e.g. '%'. 't:key' allowed. |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`; listens to none.

**Pitfalls:**

- An empty defaultValue becomes 0 (Number('') is 0), not min - set defaultValue explicitly when min > 0.
- Changing the value does NOT re-run page queries that use ${input.x} unless that named query sets autoRunOnInput: true (optional inputDebounceMs, inputMinChars) in layout.queries; otherwise re-run them with a button (refreshQueries) or another trigger.

Minimal example:

```json
{
  "id": "slider-1",
  "type": "slider",
  "content": "",
  "properties": {
    "label": "Temperature limit",
    "stateName": "temperatureLimit"
  }
}
```

## Text area (`textarea`)

Multi-line text field (e.g. an order note or comment) that publishes its text as ${input.<stateName>}. Use input for single-line values; use formbuilder when the note must be submitted to a workflow with validation.

Output: ${input.<stateName>} / {{inputs.<stateName>}}.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Text area` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `defaultValue` | string |  | Initial text; ${...} placeholders and {{...}} bindings resolved. Re-applied when it changes. |
| `rows` | number | `4` | Visible text rows. Stored as string ('4'); anything not > 0 falls back to 4. |
| `showCounter` | boolean | `false` | Shows a character counter ('n' or 'n / maxLength'). Boolean or string 'true'. |
| `required` | boolean | `false` | Shows a red * and an inline error after the user touched the control and left it empty. Boolean; the string 'true' is also accepted. It does NOT block anything else on the page (no form submit exists) - a button reading ${input.x} still runs with an empty value. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |
| `maxLength` | number |  | Maximum characters (HTML maxLength). String or number; not > 0 = unlimited. |
| `placeholder` | string |  | Placeholder text. 't:key' allowed. |
| `readOnly` | boolean | `false` | Read-only control. Boolean true or string 'true'. |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`; listens to none.

**Pitfalls:**

- Changing the value does NOT re-run page queries that use ${input.x} unless that named query sets autoRunOnInput: true (optional inputDebounceMs, inputMinChars) in layout.queries; otherwise re-run them with a button (refreshQueries) or another trigger.
- No resetKey support (unlike input/select/checkbox): the text stays after a selection change unless defaultValue changes.
- Inside SQL, ${input.x} quotes are doubled but line breaks stay; prefer passing long text to a serverAction/workflow rather than into SQL.

Minimal example:

```json
{
  "id": "textarea-1",
  "type": "textarea",
  "content": "",
  "properties": {
    "label": "Order note",
    "stateName": "orderNote"
  }
}
```

## Text field (`input`)

Single-line text/number/email/password field that publishes its value as ${input.<stateName>} for queries, button serverActionParams and bindings. It does not save anything itself: pair it with a button (serverAction or workflow) or use form/formbuilder when you need a complete submit form.

No data source. Output: ${input.<stateName>} / {{inputs.<stateName>}} (window.appBuilderActionInputs).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Text field` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `inputType` | enum | `text` | HTML input type. 'number' publishes a JS number (empty stays ''), the others a string. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `defaultValue` | string |  | Initial value. ${param.x}, ${input.x}, ${filter.x}, ${user.x} and {{...}} bindings are resolved. Re-applied (and re-published) whenever it or resetKey changes. |
| `placeholder` | string |  | Placeholder text. 't:key' allowed. |
| `required` | boolean | `false` | Shows a red * and an inline error after the user touched the control and left it empty. Boolean; the string 'true' is also accepted. It does NOT block anything else on the page (no form submit exists) - a button reading ${input.x} still runs with an empty value. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |
| `resetKey` | binding |  | Optional binding, e.g. '{{params.orderId}}'. When its resolved value changes, the field is reset to the current defaultValue and the 'touched' state clears. Empty = no reset behaviour. |
| `min` | string |  | number: minimum value (HTML min); other types: minLength. Stored as string; empty = none. |
| `max` | string |  | number: maximum value (HTML max); other types: maxLength. Stored as string; empty = none. |
| `step` | string |  | Step for inputType 'number' only (HTML step). |
| `pattern` | string |  | HTML pattern regex, e.g. '[A-Z]{2}[0-9]+'. Only browser-native validation styling; nothing blocks on it. |
| `prefix` | string |  | Text addon left of the field, e.g. 'EUR'. 't:key' allowed. |
| `suffix` | string |  | Text addon right of the field, e.g. '%'. 't:key' allowed. |
| `readOnly` | boolean | `false` | Read-only control. Boolean true or string 'true'. |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`; listens to none.

**Pitfalls:**

- Changing the value does NOT re-run page queries that use ${input.x} unless that named query sets autoRunOnInput: true (optional inputDebounceMs, inputMinChars) in layout.queries; otherwise re-run them with a button (refreshQueries) or another trigger.
- defaultValue is resolved when it changes: {{...}} bindings are resolved by the viewer and re-applied (overwriting what the user typed) whenever the bound value changes; ${param.x}/${input.x} inside the text are resolved only once (the string itself does not change).
- min/max mean value bounds only for inputType 'number'; for text they become minLength/maxLength.
- In SQL, ${input.x} is substituted as a literal: numbers bare, other text quoted; an empty input yields an empty substitution, so write NULLIF('${input.x}','') patterns for optional inputs.
- required/pattern only show feedback; nothing prevents a button from running with an empty or invalid value - gate it with the button's enabledWhen if needed.

Minimal example:

```json
{
  "id": "input-1",
  "type": "input",
  "content": "",
  "properties": {
    "label": "Customer name",
    "stateName": "customerSearch"
  }
}
```

## Toggle (`switch`)

On/off toggle with on/off texts, publishing true/false, 1/0 or custom texts as ${input.<stateName>}. Same value semantics as checkbox; pick by look.

Output: ${input.<stateName>}.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not rendered by this widget (the visible caption is properties.label). Keep empty. Only used as disclosure title fallback when the generic collapsible option is on. |
| `label` | string | `Toggle` | Caption above the control. 't:key' translation keys allowed; {{...}} bindings resolved in the viewer. |
| `stateName` | string |  | Publish name. The value is written to window.appBuilderActionInputs[stateName] (and window.appBuilderInputs) and is then usable as ${input.<stateName>} (queries, button serverActionParams/setParams, titles) and as the binding {{inputs.<stateName>}}. The value is ALWAYS also published under the component id; empty = only under the component id. Use a simple identifier (letters, digits, _). |
| `onLabel` | string | `On` | Text shown while on. 't:key' allowed. Fallback 'On' when empty - createNew also sets 'On'. |
| `offLabel` | string | `Off` | Text shown while off. 't:key' allowed. Fallback: translated 'Off'. |
| `valueFormat` | enum | `boolean` | Published value: 'boolean' = true/false, 'number' = 1/0, 'text' = trueValue/falseValue. |
| `defaultValue` | boolean | `false` | Initially on when true or 'true'. |
| `required` | boolean | `false` | Must be on: * and an error once touched and off. Blocks nothing. |
| `helpText` | string |  | Hint text under the control (replaced by the 'Required field' error while invalid). 't:key' allowed. |
| `disabled` | boolean | `false` | Disables the control. Boolean true or string 'true'. |
| `trueValue` | string | `true` | Published when on and valueFormat='text' (fallback 'true'). |
| `falseValue` | string | `false` | Published when off and valueFormat='text' (fallback 'false'). |

**Events:** emits `appbuilder-input-changed (document; detail {componentId, name: stateName \|\| componentId, value}) - on mount, whenever defaultValue changes and on every user change`; listens to none.

**Pitfalls:**

- createNew sets onLabel 'On'; set onLabel explicitly for a translated text.
- No resetKey support (checkbox has it).

Minimal example:

```json
{
  "id": "switch-1",
  "type": "switch",
  "content": "",
  "properties": {
    "label": "Only open orders",
    "stateName": "onlyOpen",
    "onLabel": "On",
    "offLabel": "Off"
  }
}
```

## Workflow form (`formbuilder`)

'Workflow form': renders a field schema and on submit runs the bound workflow with the values as input (validation, result dialog, optional guarded record context with identity/revision and a stable commandId). Use it whenever user input must be processed by a workflow (order decisions, notes, status changes); use form for plain local-table INSERT/UPDATE, parameterform for typed job parameters consumed by a serverAction button, and button for one-click actions without input.

All configuration is inside properties.schema. Optional data: schema.context.queryName (the record, exactly one row) and fields[].optionsQuery. Prefill priority per field: 1) contextField (context row) 2) prefillVariable (only without context) 3) defaultValue.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Workflow form` | Heading when schema.title is empty ('t:key' allowed). |
| `schema` (required) | json-object | `{   "fields": [] }` | The whole form definition as a JSON STRING. Must parse and have a fields array whose items all have a string id, else the form renders empty. Submit requires a valid schema (1..80 unique fields, valid types/combinations) and a workflow. |

**Events:** emits `appbuilder-data-changed (on WINDOW, detail {variable}) when exposeAsVariable is set`, `named queries re-run after a successful context submit (context.queryName + refreshQueries)`, `appbuilder-close-drawer (document; detail {target}) after a successful submit when closeDrawerOnSuccess is set, and on the cancel button`; listens to `page parameters, grid selection and page query state (re-evaluates the context automatically)`.

**Pitfalls:**

- createNew stores {"fields": []}: an empty field list is an INVALID schema - the submit button stays disabled ('The form configuration is incomplete').
- Workflow input: fields are top-level keys unless workflowPayloadVariable is set; the user context is attached by the runtime (name path). A workflow result must contain a boolean 'success' or the form reports an unverified result.
- With context: the form is disabled until the context query returns exactly ONE row whose identity/revision are valid and whose matchParams equal the page params; after a successful submit it stays locked until the context reloads.
- Without context the form resets to its initial values after success; with context it waits for the reloaded record.
- prefillVariable/exposeAsVariable use window globals, not Builder store variables.
- toggle shows field.placeholder next to the box (fallback 'Active') - set placeholder.
- Fields of type select/multiselect reject values not in the current options at submit.

Minimal example:

```json
{
  "id": "formbuilder-1",
  "type": "formbuilder",
  "content": "Add order note",
  "properties": {
    "schema": "{\"workflowName\": \"order_add_note\", \"submitLabel\": \"Save note\", \"fields\": [{\"id\": \"note\", \"label\": \"Note\", \"type\": \"textarea\", \"required\": true}]}"
  }
}
```
