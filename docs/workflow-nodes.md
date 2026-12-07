# Workflow nodes

Every node the workflow editor offers. Built-in nodes come with the editor; extension nodes are registered by
the core (listed here) and by modules (see [Modules](modules.md)) and appear in the palette's **Extensions**
group. Generated from the editor's palette and the core's node types; do not edit by hand. How the editor,
runs, approvals and schedules work: [Workflows](workflows.md).

36 built-in nodes, 11 core extension nodes.

## Basic nodes

| Node | Type | What it does |
| --- | --- | --- |
| Start | `startNode` | Entry point for the workflow |
| Response | `responseNode` | Format and return workflow response |
| Timer | `timerNode` | Wait for a specified time |
| Action | `actionNode` | Execute a generic action step |

## Flow control

| Node | Type | What it does |
| --- | --- | --- |
| Condition | `conditionalNode` | Branch based on a condition |
| Approval | `approvalNode` | Wait for user approval |
| Deadline | `deadlineNode` | Working-day deadlines from a business calendar (due date, days between, overdue) |
| Parallel | `parallelNode` | Run branches at the same time and continue when all are done |
| Wait for Event | `waitForEventNode` | Pause until an event arrives (matched by key) or the deadline passes |
| Event | `eventNode` | Trigger or wait for an event |
| Loop | `loopNode` | Repeat a sequence of steps |
| Error Handler | `errorHandlerNode` | Catch errors and route handled/unhandled paths |
| Cleanup | `compensationNode` | Register a cleanup action that always runs at the end, even after a failure |
| Process once | `idempotencyNode` | Let each case pass only once - repeats leave via the duplicate path |
| Lock key | `lockNode` | Hold a key exclusively for this run - waits if taken, releases at the end |
| Batch | `batchNode` | Process large amounts page by page, with progress and a resume point |

## Integration

| Node | Type | What it does |
| --- | --- | --- |
| Audit Record | `auditNode` | Record who changed which object - tamper-evident, required for evidence |
| HTTP Request | `httpRequestNode` | Call another server (REST/HTTP), optionally via a managed service connection |
| Data Query | `dataQueryNode` | Execute SQL via a datasource |
| Key-Value Read | `keyValueNode` | Read data from Redis/DynamoDB |
| Queue | `queueNode` | Send a message to Kafka, ActiveMQ or SQS |

## Security

| Node | Type | What it does |
| --- | --- | --- |
| Authorization | `authorizationNode` | Check user roles and permissions |

## Advanced

| Node | Type | What it does |
| --- | --- | --- |
| Decision Table | `decisionTableNode` | Evaluate rules with inputs to outputs |
| Expression | `expressionNode` | Evaluate expressions with variables |
| Script | `scriptNode` | Run a registered script: it reads the run's variables as input and answers with return { ... } or output |
| Subflow | `subflowNode` | Execute another workflow |
| Transform | `dataTransformNode` | Transform data with mappings/formulas |
| Aggregator | `aggregatorNode` | Aggregate data (sum/avg/count) |
| Function | `functionNode` | String/regex utilities |
| Join | `joinNode` | Join streams on keys |
| Validation | `validationNode` | Validate data with rules |
| Insert or update | `upsertNode` | Write a record without checking first whether it already exists |
| Connector | `connectorNode` | Run a configured connector operation (read or write) with the rights of the user the run acts for; after an approval that is the user who started it |
| Tenant property | `tenantPropertyNode` | Set or clear one property of a tenant or alias, checked and audited like tenant management (admins only) |
| List entry | `listEntryNode` | Create, change or end one list entry for a tenant, checked and audited like List Management (as the flow user) |
| Field mapping | `mappingNode` | Map fields from one data model to another, field by field |

## Extensions of the core

The palette's **Extensions** group; modules add more (the mail module's **Send mail**, for example).

### Add message (`conversation.add-message`)

Stores a sent or received message in a conversation; with a channel a public sent message is queued for delivery.

| Setting | Label | Kind |
| --- | --- | --- |
| `conversation` | Conversation reference | text |
| `entryId` | Entry answered | text |
| `kind` | Kind (out = sent, in = received) | select |
| `visibility` | Visibility | select |
| `recipients` | Recipients | text |
| `subject` | Subject | text |
| `channel` | Channel (empty: store only) | text |
| `text` | Text | multiline |

### Add note (`conversation.add-note`)

Stores an internal note in a conversation; it is never sent.

| Setting | Label | Kind |
| --- | --- | --- |
| `conversation` | Conversation reference | text |
| `entryId` | Entry answered | text |
| `text` | Text | multiline |

### Link conversation to record (`conversation.link-record`)

Ties a conversation that is about no record yet, e.g. one a mail started, to an ontology object or a dataset row.

| Setting | Label | Kind |
| --- | --- | --- |
| `conversation` | Conversation reference | text |
| `recordKind` | Record kind | select |
| `recordType` | Object type or dataset | text |
| `recordKey` | Object id or row key | text |

### Merge conversations (`conversation.merge`)

Moves a conversation into another of the same workspace and tenant; answers to the old reference land in the merged one.

| Setting | Label | Kind |
| --- | --- | --- |
| `conversation` | Conversation to merge | text |
| `into` | Merge into | text |

### Fill snippet (`conversation.fill-snippet`)

The text of a snippet for a conversation, placeholders filled, e.g. for an automatic answer.

| Setting | Label | Kind |
| --- | --- | --- |
| `snippet` | Snippet number | text |
| `conversation` | Conversation reference | text |
| `prompts` | Asked values | multiline |

### Split conversation (`conversation.split`)

Moves the chosen entries into a new conversation with the same participants.

| Setting | Label | Kind |
| --- | --- | --- |
| `conversation` | Conversation reference | text |
| `entryIds` | Entry ids | text |
| `subject` | Subject of the new conversation | text |

### Watch conversation (`conversation.watch`)

Adds a user as watcher of a conversation, or removes them; watchers are notified of new messages and notes they may read.

| Setting | Label | Kind |
| --- | --- | --- |
| `conversation` | Conversation reference | text |
| `action` | Action | select |
| `level` | Hears about | select |
| `user` | User | text |

### Read object fields (`object.get-fields`)

Reads the record fields of an object as values: a choice by its label, an object field by its title.

| Setting | Label | Kind |
| --- | --- | --- |
| `objectType` | Object type | text |
| `objectId` | Object id | text |

### Set object fields (`object.set-fields`)

Writes record fields of an object, checked by their kind and, with a user behind the run, by their rights.

| Setting | Label | Kind |
| --- | --- | --- |
| `objectType` | Object type | text |
| `objectId` | Object id | text |
| `valuesFrom` | Values from | text |
| `values` | Values | multiline |

### Service targets (`targets.clock`)

Starts the clocks of a service target policy on an object, pauses or resumes them, meets targets, reopens them, moves them to another policy or reads them.

| Setting | Label | Kind |
| --- | --- | --- |
| `operation` | Operation | select |
| `policy` | Policy | text |
| `objectType` | Object type | text |
| `objectId` | Object id | text |
| `reason` | Reason (pause) | text |
| `targets` | Targets | text |

### Emit event (`event.emit`)

Announces something this workflow did, so workflows subscribed to the event run after it.

| Setting | Label | Kind |
| --- | --- | --- |
| `conversation` | Conversation reference | text |
| `record` | Record | text |
| `name` | Event name | text |
| `data` | Data | multiline |

## Related

- [Workflows](workflows.md)
- [Conversations](conversations.md)
- [Service targets](service-targets.md)
- [Ontology](ontology.md)
