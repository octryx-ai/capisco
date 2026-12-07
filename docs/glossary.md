# Glossary

| Term | Meaning |
| --- | --- |
| Application | A set of pages with its own menu section and start page; can be limited to roles. |
| App role | A role such as `IT_AGENT` that applications, menus, workflow start nodes and approvals name. |
| Approval | A workflow step that waits for a person's decision; can require roles and a second person (four eyes). |
| Builder | A person who may change what a workspace owns (pages, workflows, datasets, its ontology). |
| Business calendar | Working days, holidays, a time zone and working hours; deadlines and service targets count in it. |
| Clock | The running time of one service target on one record: running, paused, met, breached. |
| Conversation | The message history of one record: messages in and out, internal notes and events. |
| Data source | A connection to a database or store; read-only by default. |
| Dataset | A named query or table on a data source, with columns and metrics; pages and the ontology read through it. |
| Draft | The unpublished version of a page, workflow or ontology; viewers see the published one. |
| Global object | An object no workspace owns, shared by assigning it to workspaces. |
| Module | A separately shipped jar that adds connectors, channels, workflow nodes, triggers or applications. |
| Object | A business object of the ontology (a ticket, a server), read from a dataset row. |
| Object page | The page Capisco shows for one object: properties, record fields, relations, timeline, actions. |
| Ontology | A workspace's model of its business objects: types, relations, taxonomies, record fields. |
| Owner | A person who manages a workspace: members, settings, export and import. |
| Page query | A query a page runs against a dataset, with page parameters and filters filled in as escaped values. |
| Policy | A named set of service targets (e.g. first response in 1 h, resolution in 8 h) and the calendar they count in. |
| Publish | Make a draft the version everyone uses. |
| Record field | A field a team adds to an ontology type, kept by Capisco instead of a table column. |
| Snippet | A reusable text for answers and notes, with placeholders. |
| Staging | Moving a configuration between installations as a ZIP of JSON files. |
| Taxonomy | A tree of concepts (with synonyms) that classifies objects. |
| Tenant | An organisational unit users belong to; rows of data are limited to the user's tenants. |
| Trigger | What starts a workflow without a person: a mail, a workspace event, a queue message, a timer. |
| Watcher | A person told about new messages of a conversation. |
| Workflow | A graph of nodes that does the work behind a page or reacts to events. |
| Workspace | A team's space that owns applications, pages, workflows, datasets and its ontology. |
| Workspace event | A change Capisco announces inside a workspace, such as a new message or a missed target. |
