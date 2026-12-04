# Custom Widget SDK

Custom widgets extend the App Builder without rebuilding or redeploying the
frontend. A custom widget is an HTML/JS snippet that runs in a **sandboxed
iframe** (`sandbox="allow-scripts allow-forms"` - no access to cookies,
localStorage or the parent DOM) and talks to the platform through the
**widget bridge**.

## Creating a widget

1. As ADMIN, open the component palette in the App Builder editor and choose
   **"Manage custom widgets"**.
2. Fill in the name (technical, becomes `custom:<name>`), label, category, code
   and properties schema, set **Enabled** and save.
3. The widget appears in the palette right away and can be placed on pages like
   any other widget.

The widgets can also be managed over REST: `GET/POST/PUT/DELETE /api/appbuilder/custom-widgets`.

## The code

The code is the **body** of an HTML document (no `<html>`/`<head>` needed).
Scripts in `<script>` tags run after loading; the global `Widget` API is
available from the first moment.

```html
<div id="app" style="padding:16px;">
  <h3 id="title" style="margin:0 0 8px;">...</h3>
  <button id="btn" style="padding:6px 12px;">Run workflow</button>
  <pre id="out" style="font-size:11px;color:#555;"></pre>
</div>
<script>
Widget.onProps(function(props) {
  document.getElementById('title').textContent = props.title || 'My widget';
});
document.getElementById('btn').onclick = function() {
  Widget.runWorkflow(Widget.props.workflowName, { source: 'custom-widget' })
    .then(function(result) {
      document.getElementById('out').textContent = JSON.stringify(result, null, 2);
      Widget.notify('Workflow finished', 'success');
    })
    .catch(function(err) { Widget.notify(err.message, 'error'); });
};
Widget.setHeight(220);
</script>
```

## Widget API (bridge)

| API | Description |
| --- | --- |
| `Widget.props` | Object with the configured properties (see schema). Filled by the host. |
| `Widget.onProps(cb)` | Called on every property change; called immediately when props are already present. |
| `Widget.runWorkflow(name, payload)` | Runs the workflow `name` with `payload` as input. Returns a **Promise** with the workflow result (`status`, `data`, ...). Runs in the context of the signed-in user. |
| `Widget.notify(message, type)` | Toast in the host application. `type`: `'info'` (default), `'success'`, `'error'`. |
| `Widget.setHeight(px)` | Sets the widget height (40-2000 px). Call it whenever the content changes. |

On failure, the `runWorkflow` promise is rejected with `Error(message)`.

## Properties schema

A JSON array; every field appears in the editor's properties panel and ends up
in `Widget.props` under its `key`:

```json
[
  { "key": "title",        "label": "Title",         "type": "text", "defaultValue": "My widget" },
  { "key": "workflowName", "label": "Workflow name", "type": "text", "defaultValue": "" }
]
```

Supported `type` values: `text`, `number`, `boolean`, `select` (with `options`), `textarea`.
Properties support the usual platform bindings (`{{selection.*}}`,
`{{queries.name.data[0].x}}`, `{{params.*}}`, `{{user.*}}`, `{{vars.*}}`) - the
values arrive in the widget already resolved.

## Theme integration

The active theme exposes its tokens as CSS variables. They are not available
inside the iframe automatically; to use theme colours, read them from props or
use neutral colours. On the canvas the following apply: `--apb-primary`,
`--apb-surface`, `--apb-text`, `--apb-heading`, `--apb-border`, `--apb-radius`
and `--apb-chart-1..12` (chart palette).

## Limits and security

- No access to `parent`, cookies, tokens or the application's localStorage -
  only the `Widget` bridge.
- Network calls from inside the widget (fetch to other APIs) are subject to the
  target API's CORS policy; backend access should go through
  `Widget.runWorkflow` (auth, audit and error handling apply there).
- Height between 40 and 2000 px; the host clamps `setHeight`.
