# Conversation widget

The **Conversation** widget (`conversation`, palette category Data) puts the conversation of one record at the centre
of a record page: a ticket, a case, a request. It shows what was received and sent, the team's internal notes and
the record's events in one stream, and answers start a workflow.

![Conversation widget with an open reply composer](images/conversation-widget.png)

## When to use it

- A record has a message history (mails, portal messages, chat transcripts) and people answer from the page.
- Internal notes and status events belong next to the messages, not in a separate tab.

Use **Comments** for a simple note thread stored in Capisco, and **Timeline** for read-only event history.

## What it shows

| Entry kind | Look |
|---|---|
| Received message (`in`) | full-width card: avatar initials, author, address or role, time, recipients (collapsed after two), subject, body |
| Sent message (`out`) | the same card with an accent edge |
| Internal note (`note`) | tinted card with a dashed edge and an **Internal** label |
| Event (`event`) | one compact line between the cards: text, author, time |

Messages marked internal look like notes. Long bodies start folded (**Show more**), quoted text (`> ` lines and the
"... wrote:" line before them) is folded behind **Show quoted text**, and an entry with a parent shows **In reply
to ...**, which jumps to that entry. Day separators (Today, Yesterday, date) split the stream. The toolbar has
filter chips with counts (All, Messages, Notes, Events), the order switch (oldest or newest first), **Latest** and
**New message**.

## How to set it up

Conversations stored in Capisco (see [conversations.md](conversations.md)) need no SQL: add a page query of kind
**Provider**, choose **Conversation entries** and map its `conversation` parameter (or `recordKind`, `recordType`,
`recordKey`) to page parameters. The server leaves internal entries out for readers outside the team, and the rows
already use the column names below. For the composer pick a workflow with the node **Add message** or **Add note**.

For entries kept in your own tables:

1. Add a page query that returns one row per entry of the record, e.g. for a page opened with `?record_id=4711`:

   ```sql
   SELECT id, created_at, kind, author, author_address, recipients, subject, body, visibility,
          attachments, parent_id
   FROM request_entries
   WHERE request_id = ${param.record_id}
     AND (visibility = 'public' OR (',' || '${user.roles}' || ',') LIKE '%,AGENT,%')
   ```

2. Drop a **Conversation** widget on the page and choose the query under **Data source**.
3. Under **Fields** name the columns if they differ from the defaults (`id`, `created_at`, `kind`, `author`,
   `author_address`, `recipients`, `subject`, `body`, `visibility`, `attachments`, `parent_id`).
4. Under **Actions and workflow** choose the workflow that **Send** starts and adjust its input.

## Settings

| Setting | Property | Meaning |
|---|---|---|
| Page query | `queryName` | one row per entry; the only data source |
| Fields | `idField` ... `parentField` | column per entry field |
| Body format | `bodyFormat` | `text` (default) or `markdown` |
| Own kind values | `kindMap` | JSON, e.g. `{"customer":"in","agent":"out"}` |
| Sort order | `sortOrder` | initial order, `asc` (default) or `desc` |
| Fold bodies longer than | `collapseLines` | lines, default 12 |
| Density | `density` | `standard` or `compact` |
| Empty text | `emptyText` | text without entries |
| Workflow | `workflowId` (`workflowName`) | started by every Send |
| Workflow input | `workflowInput` | JSON object, see below |
| Actions on each entry | `entryActions` | `reply,replyAll,forward,note` |
| New message button | `newMessage` | on by default |
| Reload all page queries | `refreshQueries` | on by default; off reruns only the widget's query |
| Maximum message length | `maxLength` | default 20000 characters |
| Hide internal entries for roles | `hideInternalForRoles` | comma list of roles |
| Workflow of "Move to new conversation" | `splitWorkflowId` | optional; offers the action on each entry (see below) |

Kinds the widget knows without `kindMap`: `in`, `inbound`, `incoming`, `received`; `out`, `outbound`, `outgoing`,
`sent`, `reply`; `note`, `internal`, `comment`; `event`, `system`, `activity`, `change`. Unknown values count as
received messages. A row is internal when its visibility column says `internal`, `private`, `true`, `1` or `yes`;
notes are always internal. Recipients may be a JSON array or text separated by commas or semicolons; attachments a
JSON list of `{"name": ..., "url": ...}` (links only, uploads are not part of this widget).

## The composer and Send

**Reply**, **Reply all**, **Forward** and **Add note** open a composer under the entry; **New message** opens one at
the top. Notes offer only **Add note**, events no actions.

- Recipients are prefilled: Reply answers the sender of a received message (or the first recipient of a sent one),
  Reply all adds every recipient, New message takes the sender of the latest received message, Forward starts
  empty. Edit them as a comma separated list.
- The subject gets one `Re:` or `Fwd:` prefix.
- **Public** or **Internal** decides the visibility; an internal message needs no recipients. Notes are internal.
- With `bodyFormat: markdown` the composer has a **Preview**.
- **Ctrl+Enter** (Cmd+Enter on a Mac) sends, **Escape** closes the composer.
- **Snippets** (for the team, when the query has the `conversation` column, as the provider Conversation entries does)
  inserts a filled [snippet](conversations.md#snippets) at the cursor; nothing is sent until Send.

Send checks the draft (text present, not too long, recipients for a public message, no control characters in a
recipient, internal entries allowed for this user), then **starts the workflow**. Nothing else happens in the browser:
storing the entry, mailing the recipients and checking rights belong into the workflow. After a successful run the
page's queries rerun (or only the widget's own query with `refreshQueries: false`) and grids and widgets receive
`appbuilder-data-changed`. A failed run keeps the composer open with the reason.

The default workflow input:

```json
{
  "recordId": "${param.record_id}",
  "action": "${composer.action}",
  "entryId": "${entry.id}",
  "visibility": "${composer.visibility}",
  "text": "${composer.text}",
  "recipients": "${composer.recipients}",
  "subject": "${composer.subject}"
}
```

| Placeholder | Value |
|---|---|
| `${composer.action}` | `reply`, `replyAll`, `forward`, `note` or `new` |
| `${composer.text}`, `${composer.subject}`, `${composer.visibility}` | what the composer holds |
| `${composer.recipients}` | list of recipients |
| `${entry.id}`, `${entry.kind}`, `${entry.author}`, `${entry.address}`, `${entry.subject}`, `${entry.parentId}`, `${entry.time}` | the entry answered (empty for New message) |
| `${entry.<column>}` | any column of that entry's query row |
| `${param.x}`, `${filter.x}`, `${input.x}`, `${user.x}` | as in other workflow buttons |

The mapping is read as JSON first and its values are filled in afterwards, so typed text can never change the shape
of the input. A value that is only one placeholder keeps its type: `"${composer.recipients}"` arrives as a list. Inside other text a list is joined with `, ` (`"To: ${composer.recipients}"`); use that form when a
workflow node needs plain text, e.g. a SQL parameter. An
input that is not a JSON object is reported at the composer and nothing runs. The workflow runs with the signed-in
user and the page, like every workflow button (see [page-queries.md](page-queries.md) and
[workspaces.md](workspaces.md)).

## Move to new conversation

With a split workflow set, the team sees **Move to new conversation** on every message and note (when the
conversation has more than one). It asks for the new subject and starts the workflow with `conversation`,
`entryIds` (a list with the entry) and `subject`; put the node **Split conversation** in that workflow, mapping the
three inputs, and whatever else should happen (e.g. a new ticket row for the new conversation).

## Security and permissions

- **The page query is the security boundary.** `hideInternalForRoles` only hides internal entries, the Notes filter,
  Add note and the Internal choice on screen. Rows the page query returns reach the browser, so the query itself must
  leave out internal rows for users who may not read them. `${user.roles}` and `${user.username}` are filled by the
  server from the session (roles without the `ROLE_` prefix, comma separated); a value the browser sends for them is
  ignored.
- Bodies are never inserted as HTML: plain text stays text, Markdown is escaped first and then cleaned by the shared
  sanitiser (the same one HTML widgets use). Links and attachments open only for http(s), mailto, tel and relative
  addresses, in a new tab without the opener.
- The workflow decides what a send may do. Check its input on the server (allowed visibility, recipients, length,
  that the entry belongs to the record) and keep approvals or roles on the workflow where needed.
- Who may open the page and run the workflow follows the page and workspace rules; the widget adds no rights.

In the editor the widget shows sample entries while its query has no rows; Send is off there.
