# Widgets: Basic

Text, headings and simple content.

Generated from the widget catalogue of the App Builder; do not edit by hand. How pages, queries and buttons
work: [Page queries, buttons and scripts](page-queries.md). All families: [Widgets](widgets.md).

[Heading](#heading-heading) · [HTML](#html-html) · [Text](#text-text)

## Heading (`heading`)

Section or page title (h1-h6) with optional icon. Use text for body copy, divider for a labelled separator.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | binding | `New heading` | Heading text; 't:key' translated, {{...}} bindings resolved in the viewer. Empty renders 'Heading'. |
| `level` | enum | `h2` | Level/size (24/20/18/16/14/12 px). |
| `align` | enum |  | Alignment. |
| `icon` | string |  | Optional icon name (Lucide, react-icons or FontAwesome class). |
| `iconPlacement` | enum |  | '' = icon inline before the text; 'tile' = icon in a soft square above the heading (empty states). |
| `fontSize` | string |  | Override like '22px' (must match /^\d{1,2}px$/); not in the panel. |

**Pitfalls:**

- ${param.x} is not resolved in headings; use {{params.x}}.

Minimal example:

```json
{
  "id": "title",
  "type": "heading",
  "content": "Order management",
  "properties": {
    "level": "h2"
  }
}
```

## HTML (`html`)

Sanitised HTML template filled with ${field} values of one row (selected row or own detail query); can split a value into a bullet list. Use for formatted free text and legacy hint lists; use recordsummary for labelled values, text for plain text.

Row source: 1) queryName -> first row; 2) properties.dataset + properties.detailQuery (SQL with ${field}/${param.x}) -> first row; 3) the selected row (listenTo). Fixed HTML without placeholders always renders.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Tile title (when properties.html exists). ${field} placeholders allowed; parts whose placeholders are empty disappear. Legacy: if properties.html is absent, content IS the HTML. |
| `html` | string | `<p>New HTML content</p>` | The HTML template. ${field}, ${param.x}, 't:' allowed. Sanitised: scripts/iframes/event handlers are removed. |
| `listenTo` | string | `capiscoSelectedRow` | Selection variable used when there is no query. |
| `splitSeparator` | string |  | If set (e.g. ' \| '), the resolved content is split and rendered as a <ul> list. |
| `queryName` | string |  | Named page query; its first row fills the placeholders. |
| `requiredQuery` | string |  | With queryName: a second named query that must have a row first. |
| `dataset` | string |  | Dataset id for detailQuery (NOTE: inside properties, not the component-level dataset). Not editable in the panel. |
| `detailQuery` | string |  | SQL run against properties.dataset, with ${field} of the selected row / ${param.x}; first row is used. Not sent while a required placeholder is empty. |
| `tone` | enum |  | Optional evidence styling class (apb-evidence-<tone>). |

**Events:** emits none; listens to `row-selected (selection mode)`.

**Pitfalls:**

- <iframe>, <script> and inline handlers are stripped - use the iframe widget to embed pages.
- A template that only contains placeholders renders the 'select a row' message until values exist.
- {{...}} bindings are resolved too (generic), but ${...} is the native syntax here.

Minimal example:

```json
{
  "id": "note",
  "type": "html",
  "content": "",
  "properties": {
    "html": "<p><strong>Note:</strong> check the customer before closing.</p>"
  }
}
```

## Text (`text`)

A line or paragraph of plain text with a typographic variant (title, body, muted, caption, metric...). Values can be bound with {{...}} (e.g. {{queries.orderDetail.data[0].status}}). Use heading for section titles, html for formatted markup, recordsummary for labelled values.

No own data path; content is resolved through {{...}} bindings (selection, queries, params, user, vars, row) and 't:' keys.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | binding | `New text` | The text. 't:key' is translated; {{...}} bindings are resolved in the viewer. ${...} placeholders are NOT resolved here. |
| `variant` | enum | `default` | Typographic style (metric = large tabular number). |
| `align` | enum |  | Text alignment. |
| `color` | string |  | CSS colour override. |
| `icon` | string |  | Optional leading icon: Lucide name ('Info'), react-icons name ('FaUser') or FontAwesome class ('far fa-clock'). |
| `minHeight` | number |  | Minimum height in px (max 400) to align tiles in a row. |
| `multiline` | boolean | `false` | true/'true': keep line breaks. |
| `nowrap` | boolean | `false` | true/'true': no wrapping. |
| `hideWhenEmpty` | boolean | `false` | true/'true': render nothing in the viewer when the resolved text is empty. |

**Pitfalls:**

- Bindings are shown literally in the editor and resolved only in preview/viewer.
- HTML is not rendered - use html.

Minimal example:

```json
{
  "id": "intro",
  "type": "text",
  "content": "Open orders of the last 30 days.",
  "properties": {}
}
```
