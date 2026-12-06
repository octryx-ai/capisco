# Module guide

A module is a jar built only against `modules/capisco-module-api`. It contributes through Java's `ServiceLoader`:
each entry point is a class named in a file below `META-INF/services/`, with a public no-argument constructor. A
provider that fails to load, throws, or contributes an invalid or taken id is logged and left out; it never stops
Capisco. Modules are trusted code (see the trust model in the README).

| Entry point (`META-INF/services/...`) | Contributes | Page |
|---|---|---|
| `ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor` | an application: tile, menu, API paths, UI bundle, data source needs | README |
| `ai.octryx.capisco.moduleapi.connector.ConnectorProvider` | connector types | [connectors.md](connectors.md) |
| `ai.octryx.capisco.moduleapi.inbound.InboundAdapterProvider` | long-running inbound adapters, e.g. a mailbox reader | below |
| `ai.octryx.capisco.moduleapi.channel.MessageChannelProvider` | senders for the [outbox](outbox.md), e.g. mail | below |
| `ai.octryx.capisco.moduleapi.workflow.WorkflowExtensionProvider` | workflow trigger types and node types | below |

Ids are lowercase words joined by dots or dashes (`mail`, `message.received`, `mail.send`). A module cannot take an
id the core uses: the core's own nodes `conversation.add-message` and `conversation.add-note` are registered first.

## The messaging host

Inbound adapters, channels and workflow extensions receive a `MessagingHost`:

| Service | What it does |
|---|---|
| `conversations()` | `appendInbound` threads a received message and stores it in one transaction; `resolveReference`; `publicHistory` (public entries only, for quoting) |
| `outbox()` | `enqueue(channel, idempotencyKey, payload, recipients, sourceEntryId)` |
| `triggers()` | `fire(triggerType, accountId, payload, idempotencyKey)` starts the subscribed workflows |
| `setting(name)` | a setting below `app.messaging.` |

Every conversation call acts for one inbound account and stays within its tenant and workspace. A module never
reaches conversation tables itself.

**Threading** (`appendInbound`): the referenced external ids are tried right to left (for mail `References` and
`In-Reply-To`), then the conversation reference (for mail the one in the subject), and otherwise a new conversation
starts in the account's workspace. Matches outside the account's tenant and workspace are ignored. The same external
id twice in one conversation is stored once (`duplicate` in the result).

## Inbound adapters

```java
public final class InboxProvider implements InboundAdapterProvider {
    public List<InboundAdapter> adapters(MessagingHost host) {
        return List.of(new InboxAdapter(host));
    }
}

final class InboxAdapter implements InboundAdapter {
    public String type() { return "example-inbox"; }
    public String label() { return "Example inbox"; }
    public List<SettingField> settings() {
        return List.of(SettingField.text("host", "Host", true), SettingField.secret("password", "Password"));
    }
    public InboundSession open(AdapterAccount account) throws Exception {
        var client = connect(account.setting("host").orElseThrow(), account.setting("password").orElseThrow());
        return new InboundSession() {
            public PollOutcome poll() throws Exception {
                int received = 0;
                for (var message : client.newerThan(account.cursor("last").orElse(null))) {
                    host.conversations().appendInbound(message.toInboundEntry(account.id()));
                    account.saveCursor("last", message.position());
                    received++;
                }
                return new PollOutcome(received, false, null);
            }
            public void close() { client.close(); }
        };
    }
}
```

The host does the rest:

- **Accounts.** Administrators create accounts under Administration → **Messaging** → **Inbound accounts**. The form
  is the adapter's `settings()`: text, multi-line, number, yes/no, choice and secret fields. A **secret** field
  takes only a variable reference such as `${MAIL_PASSWORD}`; the value lives under Environment values, is
  resolved on every `setting()` call and is never shown or returned.
- **Lease per account.** Only the instance holding an account's lease opens its session, so one mailbox is never
  read twice. The lease is renewed every pass and released on stop, failure and shutdown; when an instance dies its
  accounts move on after `app.messaging.inbound.lease-seconds`.
- **Polling.** `poll()` runs at the adapter's `pollInterval()`, at once again when it returns `moreWaiting`, one call
  at a time per account, on a small pool (`app.messaging.inbound.threads`).
- **Health and backoff.** The page shows `RUNNING`, `WAITING`, `BACKOFF`, `STOPPED` or `UNAVAILABLE` (no adapter
  installed), the last poll, the last error and the received count. A failed `open` or `poll` closes the session and
  waits a doubling backoff (`backoff-seconds` up to `max-backoff-seconds`) before the next start.
- **Cursors.** `cursor()` and `saveCursor()` keep adapter state (for mail the UID position) per account, written at
  once in their own transaction.

![Inbound accounts with health](images/messaging-accounts.png)

## Channels

```java
public final class EchoChannelProvider implements MessageChannelProvider {
    public List<MessageChannel> channels(MessagingHost host) {
        return List.of(new MessageChannel() {
            public String id() { return "echo"; }
            public String label() { return "Echo"; }
            public DeliveryReport send(OutboundMessage message) {
                return DeliveryReport.all(message.recipients(), RecipientStatus.ACCEPTED, "250 ok");
            }
        });
    }
}
```

`send` gets only the recipients still open and answers per recipient: `ACCEPTED`, `DEFERRED` (retry), `REJECTED`
(never retried) or `UNCERTAIN` (may have been taken; waits for a person). An exception counts as deferred for every
open recipient. The idempotency key is the same on every attempt, so a channel can derive a stable message id from it
(for mail one `Message-ID` over all retries). Declare `resendSafeAfterInterruption()` only when the target
deduplicates by that key. Leases, backoff and the uncertain state belong to the host, see [outbox.md](outbox.md).

## Workflow trigger types and node types

```java
public final class InboxWorkflow implements WorkflowExtensionProvider {
    public List<WorkflowTriggerType> triggerTypes(MessagingHost host) {
        return List.of(new WorkflowTriggerType("message.received", "Message received",
                "A message arrived in an inbound account", List.of("conversation", "entryId", "from", "subject")));
    }
    public List<WorkflowNodeType> nodeTypes(MessagingHost host) {
        return List.of(new SendMessageNode(host));
    }
}
```

- **Triggers.** The module calls `host.triggers().fire("message.received", accountId, payload, key)` after it stored
  a message. Administrators choose which workflows a trigger type starts (Messaging → **Triggers**), for all accounts
  or one. Only workflows of the account's workspace and Global workflows start; the same key fires once. The payload
  is the run's input; `_trigger` and `_accountId` are added by the host and cannot be sent by the module.
![Messaging, Triggers: which workflows a trigger type starts](images/messaging-triggers.png)

- **Nodes.** A node type appears in the workflow editor's **Extensions** group; its `settings()` are the node form.
  At run time the host fills run variables (`${input.text}`) into the declared settings only and calls
  `execute(NodeCall)`; the result becomes the node's variable. An exception, or `success=false` with `error`, fails
  the node. `NodeCall` names the workflow's workspace and the user the run acts for.

## Account and settings UI

The host renders account forms and node forms from `SettingField` lists, so a module needs no frontend for
configuration. A module with its own screens ships a UI bundle through its `CapiscoModuleDescriptor`
(`getUiBundlePath()`), mounted like other module applications.

## Settings

| Property | Default | Meaning |
|---|---|---|
| `app.messaging.inbound.tick-ms` | `5000` | gap between runtime passes |
| `app.messaging.inbound.lease-seconds` | `90` | account lease; another instance takes over after it |
| `app.messaging.inbound.backoff-seconds` | `30` | wait after the first failure |
| `app.messaging.inbound.max-backoff-seconds` | `1800` | longest wait |
| `app.messaging.inbound.threads` | `4` | parallel polls per instance |
| `app.messaging.<name>` | | module settings read with `host.setting(name)` |

The runtime runs on instances that run jobs (`APP_INSTANCE_ROLE` `BOTH` or `WORKER`).

## Permissions

Messaging administration (accounts, triggers, outbox) is for administrators. The extension node catalogue is open to
those who build workflows. What a node or adapter may touch is decided by the host services above, never by the
module.
