# App Builder

The App Builder makes pages from widgets: tables, charts, forms, maps, graphs, conversations and more, bound to
queries on your datasets, with buttons that start workflows. Pages belong to **applications**; an application has its
own menu section, start page and roles.

## Pages and versions

App Builder (`/appbuilder`): create an application, then pages in it. A page is edited at
`/appbuilder/<id>/edit` and viewed at `/appbuilder/<id>/view`.

![A page in the App Builder: the published version, page parameters and preview](images/app-builder/page-editor.webp)

- **Draft and publish.** Saving keeps a draft; viewers see the published version. Every save is a revision: the page
  lists its revisions and versions, shows the difference to the published one, restores an older revision as the new
  draft or makes an older version active again.
- **Check.** The page check reads the layout of the working revision and reports problems without running anything;
  a query check runs a page query once to see what it returns.
- **Permissions.** A page can be limited to roles and groups; an application and its menu entries name roles too.
- **Start templates.** A new page can start from a template: a filled-in page whose few questions you answer while
  the tiles show live data.

## Layout

A page is a column of **containers**, each holding widgets on a 12-column grid.

| Setting | What it does |
| --- | --- |
| `columnFlow` | `stacks` (each column stacks its widgets), `rows` (widgets flow row by row) or `regions` (a main area and a context column, `contextColumn`) |
| sections | `sectionMode` `tabs` or `sections` with headings; tabs can stick to the top and load lazily |
| `sticky`, `collapseOnScroll` | a header container that stays on top and shrinks while scrolling |
| `visibility` | show a container only to roles or groups (empty: everyone) |
| `visibleWhen` | show a container or widget only while a binding is true, e.g. `{{queries.ticket.data.length}}` |
| `mobileBehavior` | `stack` (one column on a phone) or `keep` |
| free grid | a container whose tiles sit freely on N columns and fixed-height rows |

Page settings `canvasMaxWidth` (with `canvasMaxWidthType` `%` or `px`) and `canvasPadding` size the page; the
page surface `canvasSurface` is `card` (one card around the content) or `edge`: the page drops the shell's margin
and a container holding an embedded application (iframe widget) runs from the navigation to the window's edge
without a tile frame, while the other containers keep the padding - for JupyterLab or MLflow inside a page.

How everything looks is the one Capisco design; see [Design](design.md).

## Data on a page

- **Page queries** read datasets with SQL (or ask a data provider such as conversation entries). `${param.x}` page
  parameters and `${filter.x}` filter values are filled in by the server as escaped values. See
  [Page queries, buttons and scripts](page-queries.md).
- **Page parameters** come from the URL (`?ticket_id=INC-7`). Page setting `paramTypes` declares a parameter as text
  or number; `requiredPageParameters` names those a page needs, and `missingContextMessage` says what to do without
  them.
- **Bindings** `{{...}}` read queries, parameters, the selection and variables in widget properties; they are a
  small expression language without functions of their own (only listed calls such as `includes`).
- **Filters.** A filter bar widget, or the page's own *Time range & filters* strip at the top, writes `${filter.x}`
  values; queries re-run when they change, always under the viewer's tenants.
- **Cross-filter.** With page setting `crossFilter: 'on'`, clicking a chart bar or a table value filters the other
  charts of the page (`${filter.cf.<field>}`); each widget decides whether it sends, receives or ignores cross-filters,
  and the source widget is never filtered by its own click.
- **Windows.** A button or link can open another page in a window over the current page (`/appbuilder/<id>/window`).

## Actions

Buttons, grid actions, forms and the conversation composer start **workflows**, never code of the page: the
workflow decides and checks, the page only shows. A button can ask for values first, pass the selected row and page
parameters, refresh the page's queries afterwards, set page parameters or navigate. See [Workflows](workflows.md).

## Widgets

Every widget with all its properties: [Widgets](widgets.md).

## Related

- [Page queries, buttons and scripts](page-queries.md)
- [Widgets](widgets.md)
- [Design](design.md)
- [Workspaces](workspaces.md)
