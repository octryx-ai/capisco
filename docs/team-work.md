# Team work

The building blocks a team uses to work on records together - a help desk, a claims team, an order desk - without a
module of its own. Each is generic: it works on any record of any workspace, and the pages, queues and states of the
team are App Builder content of that workspace.

| Block | What it does | Page |
| --- | --- | --- |
| Conversations | the message history of a record: mails in and out, internal notes, events; one stream per record, with team and outside participants | [Conversations](conversations.md) |
| Conversation widget | the history on a page, with a composer whose Send runs a workflow | [Conversation widget](conversation-widget.md) |
| Mail | mailboxes, sending identities, signatures, threading and loop protection (mail module) | [Mail setup](mail-setup.md) |
| Watchers | people told in the notification bell about new messages of a conversation | [Conversations → Watchers](conversations.md#watchers) |
| Snippets | reusable answers with placeholders, also from the record (`{{record.<field>}}`) | [Conversations → Snippets](conversations.md#snippets) |
| Workspace events | changes that start workflows: a new message, changed record fields, a target at risk, your own events | [Workflows → Triggers](workflows.md#triggers-and-workspace-events) |
| Record fields | fields a team adds to an ontology type without a table column, with history and rights per field | [Ontology → Record fields](ontology.md#record-fields) |
| Service targets | working-time clocks per record (first response, resolution) with business calendars, pause, breach and escalation | [Service targets](service-targets.md) |
| Attachments | files of messages, stored once and checked | [Attachments](attachments.md) |
| Outbox | reliable sending of outgoing messages | [Outbox](outbox.md) |

## How they fit together

A typical desk: a mail arrives (mail module, trigger **Mail received**); a workflow opens a record for it, links the
conversation to the record (**Link conversation to record**) and starts its service targets. Agents answer from the
conversation widget; the first answer meets the first response. **Wait for the customer** pauses the clocks, the
customer's answer (`conversation.entry-added`) resumes them. A missed target (`target.breached`) starts an
escalation workflow. Record fields hold what the team adds on the way; snippets put them into answers. The
configuration - workflows, pages, the ontology with its record fields, policies, snippets and event triggers -
travels with the workspace's [staging](staging.md) export; the records' conversations, clocks and field values stay.

## Related

- [Workflows](workflows.md), [Workflow nodes](workflow-nodes.md)
- [Ontology](ontology.md)
- [Modules](modules.md)
