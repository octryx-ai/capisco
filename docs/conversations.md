# Conversations

A **conversation** is the message history of one record: what was received and sent, the team's internal notes
and system events, in one stream. The core stores conversations; channels such as mail come from modules (see
[modules.md](modules.md)) and write through the same rules.

![A conversation widget reading the conversation entries provider](images/conversation-provider.png)

## What is stored

| Part | Content |
|---|---|
| Conversation | public reference (e.g. `C-7KQ2M4XD`), tenant, owning workspace, subject, record link, status |
| Entry | kind (`in` received, `out` sent, `note`, `event`), visibility (`public`, `internal`), author name, address and user, recipients, subject, text, cleaned HTML, parent entry, channel, external id, delivery status, time |
| Participant | address (compared without case), display name, role (`REQUESTER`, `CC`, `AGENT`), external flag |
| Alias | an old reference and where it leads: `MERGED` forwards it, `SPLIT` records lineage |

- The **record link** names an ontology object (`OBJECT`, type key, id) or a dataset row (`ROW`, dataset, key).
  A conversation started without one (by a mail, say) gets it later with the node **Link conversation to record**,
  e.g. once the workflow has made a ticket for the mail; it is linked once, and the history gets an event.
- An entry's **id never changes**, also when merge or split moves it to another conversation. Its content is never
  edited; only the delivery status of a sent message follows the [outbox](outbox.md).
- HTML is cleaned before it is stored: formatting and links stay, scripts, styles, forms, images and every other
  external resource are removed. The plain text is kept next to it.
- The public reference is random (prefix `app.conversations.reference-prefix`, default `C`), so it shows neither
  counts nor order.

## Who sees what

Every read and write resolves the viewer on the server from the session and, when given, the page. Rules apply in
this order:

1. **Tenant.** A conversation of a tenant the viewer cannot see does not exist for them. A conversation without a
   tenant is visible only to callers that reach every tenant.
2. **Team.** Administrators, members (owners and builders) of the owning workspace, and users reading through a page
   of that workspace on which they have VIEW see everything, internal entries included. Global conversations (no
   workspace) belong to administrators.
3. **External participants.** A signed-in user whose e-mail is an external participant sees the **public messages
   only**: never notes, internal messages or internal events. Users with a role named in
   `app.conversations.external-roles` (default `EXTERNAL`) are never treated as team, also not through a page.
4. Everybody else gets "not found", the same answer as for an unknown reference.

External participants may add public received messages only, always under their own address. Internal entries
never reach the outbox, so they are never sent to anyone.

## Using it on a page

The page data provider **Conversation entries** (`conversation.entries`) feeds the
[conversation widget](conversation-widget.md) without SQL. Parameters: `conversation` (a reference), or
`recordKind`, `recordType` and `recordKey` for the newest open conversation of a record. Its columns are the
widget's defaults (`id`, `created_at`, `kind`, `author`, `author_address`, `recipients`, `subject`, `body`,
`visibility`, `attachments`, `parent_id`) plus `body_html`, `delivery_status`, `event_type` and `conversation`.
Attachment links in a row carry a short download token for the reader (see [attachments.md](attachments.md)).

1. In the Builder add a query of kind **Provider**, choose **Conversation entries** and map `conversation` to a page
   parameter, e.g. `${param.conversation}`.
2. Drop a **Conversation** widget and pick that query.
3. Set the widget's workflow to one that uses the node **Add message** or **Add note** (below).

## Workflow nodes

Two nodes in the editor's **Extensions** group write entries:

![The conversation nodes in the Extensions group of the workflow editor](images/workflow-extension-nodes.png)

| Node | Settings |
|---|---|
| Add message (`conversation.add-message`) | conversation reference or the entry answered, kind (`out` sent, `in` received), visibility, recipients, subject, text, channel |
| Add note (`conversation.add-note`) | conversation reference or the entry answered, text |
| Watch conversation (`conversation.watch`) | conversation, user (empty: the user running the workflow), watch or stop, messages and notes or messages only |
| Merge conversations (`conversation.merge`) | the conversation to merge, the one to merge into |
| Split conversation (`conversation.split`) | conversation, entry ids, subject of the new conversation |
| Fill snippet (`conversation.fill-snippet`) | snippet number, conversation, asked values as JSON; returns `text` |
| Link conversation to record (`conversation.link-record`) | conversation, record kind (`OBJECT` or `ROW`), object type or dataset, object id or row key |
| Emit event (`event.emit`) | event name, conversation, record, data as JSON (see [Workspace events](#workspace-events)) |

A node acts for the workflow's workspace, within the tenants of the user the run acts for. With a **channel** a public
sent message is queued in the outbox in the same transaction; without one it is only stored. Mail needs a sender
identity and signature, so it is sent with the mail module's own node **Send mail** (see
[mail-setup.md](mail-setup.md)); the `mail` channel refuses messages without an identity. Recipients left empty mean the conversation's external participants. Entries a workflow writes, and its events, carry the first and last name of the user the run acts for. From the widget's composer the
input `${entry.id}` and `${composer.text}` fit the settings `entryId` and `text`.

## Merge and split

- **Merge** (`POST /api/conversations/{ref}/merge`, `{"into": "<target>"}`) moves every entry and participant of a
  conversation into another of the same tenant and workspace. The old reference becomes an alias of the target, also
  for aliases that pointed to it, and the target gets a `merged` event.
- **Split** (`POST /api/conversations/{ref}/split`, `{"entryIds": [...], "subject": "..."}`) moves the chosen
  entries to a new conversation with the same participants and record link; at least one entry stays. The original
  keeps its reference, both sides get a `split` event, and a reply to a moved message (by its external id) reaches
  the new conversation.

Both need full (team) access to both conversations and run as one transaction. In a workflow, use the nodes
**Merge conversations** and **Split conversation**; the [conversation widget](conversation-widget.md) offers
**Move to new conversation** on each entry when a split workflow is set. Merging carries the watchers along, splitting
copies them, and an answer to the old reference of a merged conversation lands in the target.

## Workspace events

What happens in conversations starts workflows of the conversation's workspace, after the change is saved:

| Event | Input |
|---|---|
| A conversation got a message or note (`conversation.entry-added`) | `conversation`, `entryId`, `kind` (`in`, `out`, `note`), `visibility`, `author`, `channel`, `subject` |
| Someone joined a conversation (`conversation.participant-added`) | `conversation`, `address`, `role`, `external` |
| Conversations were merged (`conversation.merged`) | `conversation` (the target), `mergedFrom`, `actor` |
| A conversation was split (`conversation.split`) | `conversation` (the new one), `splitFrom`, `entries`, `actor` |

A workflow announces its own events with the node **Emit event**, e.g. `ticket.assigned` after an assignment; other
workflows subscribe to **Custom event** with that name. Subscribe under Messaging → **Triggers** → **Start a
workflow**. Only active user workflows of the event's own workspace run, each event once (by its key), and history
events never start anything. A workflow started by an event may cause further events only three levels deep, so a
workflow that answers its own events stops by itself. Modules publish events through the host's trigger gateway.

![A custom event subscription](images/conversations/custom-event.webp)

## Watchers

A watcher is told about new messages and notes of a conversation in the notification bell. Watchers are added and
removed with the node **Watch conversation**, e.g. by a **Watch** button or in the workflow that assigns a ticket. The
team only adds people who can read the conversation; a run from a page remembers that page.

Every notification is checked against what the watcher may read at that moment: their roles, workspaces, tenants and
the page they watch through. Someone who lost access hears nothing, a customer who watches hears only about public
messages, and nobody is told about their own entry. The page data provider **Conversation watchers**
(`conversation.watchers`, parameter `conversation`) lists them for the team, with a `me` column for a toggle.

## Search

The page data provider **Conversation search** (`conversation.search`) searches subjects and texts of all
conversations the reader may see. Parameters: `q` (words, `"a phrase"`, `-without`), `kind` (`in`, `out`, `note`),
and `facets=kind` for one row per entry kind with its count. A hit row has `conversation`, `subject`, `snippet` (the
match marked with « »), `matches`, `last_match` and `workspace_id`.

Every candidate goes through the same visibility rules as reading: other workspaces and tenants never appear, and a
customer finds public messages of their own conversations only. On PostgreSQL it is full text with ranking (the
`simple` configuration, so it works in every language without stemming) and an index created at start; on other
databases it is a contains search. At most 500 matching entries are considered per search.

## Snippets

Snippets are reusable texts for answers and notes: the team's of a workspace, edited by its team, and each person's
own. In the widget's composer, **Snippets** lists them, asks for values a snippet needs and inserts the filled text
at the cursor; **Manage snippets** creates and edits them. Every save keeps the earlier text as a version.

Placeholders: `{{requester.name}}`, `{{requester.address}}`, `{{conversation.reference}}`,
`{{conversation.subject}}`, `{{me.name}}`, `{{me.address}}`, `{{today}}` and `{{prompt.<name>}}` for asked values.
`{{me.name}}` is the writer's first and last name (the user name when none is set). A text with any other
placeholder is refused when saved. Filling needs full access to the conversation, so a snippet
never shows what its user could not read; outsiders see no snippets at all. The node **Fill snippet** gives a
workflow the filled text, e.g. for an automatic answer. Team snippets travel with their workspace's staging export; personal ones never do.

## REST API

| Call | Purpose |
|---|---|
| `GET /api/conversations?recordKind=&recordType=&recordKey=` | conversations of a record the caller may see |
| `POST /api/conversations` | start one (`workspaceId`, `subject`, record link, `participants`) |
| `GET /api/conversations/{ref}` | the conversation, participants and (for the team) lineage; old references resolve |
| `GET /api/conversations/{ref}/entries` | the visible entries, oldest first |
| `POST /api/conversations/{ref}/entries` | store an entry (`kind`, `visibility`, `text`, `html`, `recipients`, `parentId`); nothing is sent |
| `POST /api/conversations/{ref}/participants` | add a participant (team only) |
| `GET /api/conversation-snippets?conversation=` | the snippets usable in that conversation's workspace |
| `POST /api/conversation-snippets`, `PUT/DELETE /api/conversation-snippets/{id}` | keep snippets (`name`, `language`, `body`, `prompts`, `personal`) |
| `GET /api/conversation-snippets/{id}/versions` | earlier texts of a snippet |
| `POST /api/conversation-snippets/{id}/render` | the filled text (`conversation`, `prompts`) |

Every call accepts `pageId`; with it, VIEW on that page is checked and the page's workspace counts for the team rule.
Sending is not a REST call: a message reaches the outbox only through the workflow node **Add message** with a
channel, so approvals, roles and the audit trail of the workflow apply.

## Settings

| Property | Default | Meaning |
|---|---|---|
| `app.conversations.reference-prefix` | `C` | prefix of new public references (letters and digits, at most 8) |
| `app.conversations.external-roles` | `EXTERNAL` | roles whose users are never treated as team |
