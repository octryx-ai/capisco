# Workflows

A workflow is the work behind a page: what happens when someone presses a button, submits a form, when a mail
arrives or when a service target is missed. Capisco draws it as a graph of nodes in a visual editor; every button,
grid action, form and composer of an App Builder page starts a workflow, never code of the page itself.

## When to use one

- A person acts on a page: assign a ticket, approve a change, save a form.
- Something happens in Capisco: a message arrives in a conversation, a record field changes, a target is at risk
  (see [Workspace events](#triggers-and-workspace-events)).
- Time passes: a recurring timer, a deadline in a business calendar.

## Build one

1. Open **Workflows** in a workspace (owners and builders of the workspace, and administrators).
2. Draw the graph: drag a node from the palette onto the canvas, or click it (or press Enter on it) to place it in the
   middle of the canvas with its settings open; connect the nodes and fill in each node's settings in the inspector.
   The full list of nodes is in [Workflow nodes](workflow-nodes.md).
3. **Start node**: describe the input the workflow expects and, under *allowed roles*, who may start it. Capisco
   refuses anybody else before a node runs. A workflow only Capisco starts (by an event or a mail) names `ADMIN`, so
   no person starts it by hand.
4. Save: changes go into a **draft**. **Test** runs the draft (or any version) with sample input and shows every
   node's result.
5. **Publish** makes the draft the current version; pages, buttons and triggers run the published version. Earlier
   versions stay listed and can be tested again.
6. Switch the workflow **active** (toggle) so it can run.

![The workflow editor: node palette, graph and the workflow's availability](images/workflows/editor.webp)

Conditions on branches and in conditional nodes are JavaScript expressions with the run's variables in scope, for
example `amount > 100` or `Load_orders.data[0].status === 'open'`. A node's result is kept under its id and under its
label, with every character other than letters, digits and `_` turned into `_`: a node labelled "Load orders" is read as
`Load_orders` (`Load_orders.rowCount`, `Load_orders.data`). The inspector shows that name below the label. Data nodes
(Expression, Function, Aggregator, Join, Transform, Decision Table, Key-Value) can also keep their result under a name of
your own ("Also keep the result as"). `${...}` placeholders fill values into node settings. A condition that cannot be
evaluated fails its node.

The inspector tells what a node still needs before it can run (a data source, an address, the workflow to call) and
marks such nodes on the canvas.

## Who the run acts for

A run started from a page acts for the signed-in user: data, tenants and records are checked with that user's
rights, and `${_context.username}` names them (a payload cannot overwrite it). A run without a user - started by an
event, a mail or a schedule - acts for the workflow's own workspace. Nodes say which of the two they need.

## Lists

The **List entry** node adds, changes or ends an entry of a List Manager list, as the person the run acts for and
within their tenants; the list must be released to them. The list is chosen by name and stored by its unique
identifier, so the workflow works in every installation the list travels to. Each column gets a value (`${...}`
placeholders allowed); the list's id column is numbered when left empty. To change or end an entry, name it by a column
and its value (or its id); adding with such a column changes the active entry that holds the value instead of adding a
second one. A dry run says what it would do and writes nothing.

## Steps that run later

**Cleanup** registers a step that runs when the workflow ends, also after a failure; **Batch** loads one page at a
time through a step. Both show the settings of that step (SQL, Key-Value, Queue, HTTP) as its own node would.

## Approvals

The approval node pauses a run until somebody decides. Its settings decide who sees and decides it:
`requiredRoles` limits deciders to roles, `allowSelfApproval: false` keeps the starter from approving their own
request (four eyes), `expirationHours` ends requests nobody decided in time, and the summary fields choose what the
decider sees of the run. Open approvals appear in the approvals
panel widget and under `/api/workflow/approvals`. Tenants apply: an approval reaches only people whose tenant covers
the run.

## Triggers and workspace events

Messaging → **Triggers** subscribes a workflow to a trigger. Modules bring triggers such as **Mail received**; the
core fires workspace events after a change is saved:

| Event | When |
| --- | --- |
| `conversation.entry-added` | a message or note was added to a conversation |
| `conversation.participant-added` | someone joined a conversation |
| `conversation.merged`, `conversation.split` | conversations were merged or split |
| `object.fields-changed` | record fields of an ontology object changed |
| `target.warning`, `target.breached` | a service target clock warned or missed its target |
| `event.<name>` | a workflow announced its own event with the node **Emit event** |

Only active workflows of the event's workspace run, each event once, and a chain of events stops after three
levels. Subscriptions to workspace events travel with the workspace's [staging](staging.md) export. Details:
[Conversations](conversations.md#workspace-events), [Service targets](service-targets.md).

## Timers and schedules

The timer node waits (a delay or a point in time) and can repeat (`recurring`), which turns a workflow into a
scheduled job; the workflow monitor (`/workflows/monitor`) lists waiting timers and events and cancels them. The
deadline node counts working days in a business calendar.

## Monitor and audit

The workflow monitor (administrators, `/workflows/monitor`) lists runs with every node's input and output, and
retries a failed run. Creating and changing workflows is written to the audit log; nodes such as the audit node,
**Set object fields** and **Service targets** write their own entries.

## Reference

| Endpoint | Purpose |
| --- | --- |
| `POST /api/workflows/{id}/execute` | start the published version (as the caller) |
| `POST /api/workflows/{id}/test`, `/test-draft` | test runs for builders |
| `POST /api/workflows/{id}/publish` | publish the draft |
| `GET /api/workflow-extensions/nodes`, `/triggers` | the extension nodes and triggers available here |
| `GET /api/workflow/approvals/actionable` | approvals the caller may decide |

All endpoints: [REST API](rest-api.md#workflow).

## Related

- [Workflow nodes](workflow-nodes.md)
- [Conversations](conversations.md) and the [conversation widget](conversation-widget.md)
- [Service targets](service-targets.md), [Ontology](ontology.md) (record fields, object actions)
- [Modules](modules.md): nodes and triggers from modules
