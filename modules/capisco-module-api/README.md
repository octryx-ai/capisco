# Capisco module API

The contract a Capisco module is built against (`ai.octryx:capisco-module-api`). A module never sees core classes;
it contributes through `ServiceLoader` entry points named in `META-INF/services/`.

| Package | Entry point | For |
|---|---|---|
| `ai.octryx.capisco.moduleapi` | `CapiscoModuleDescriptor` | applications: tile, menu, API paths, UI bundle, data source needs |
| `ai.octryx.capisco.moduleapi.connector` | `ConnectorProvider` | connector types |
| `ai.octryx.capisco.moduleapi.inbound` | `InboundAdapterProvider` | long-running inbound adapters (lease per account, polling, health, backoff) |
| `ai.octryx.capisco.moduleapi.channel` | `MessageChannelProvider` | senders for the transactional outbox, reporting per recipient |
| `ai.octryx.capisco.moduleapi.workflow` | `WorkflowExtensionProvider` | workflow trigger types and node types |
| `ai.octryx.capisco.moduleapi.admin` | `AdminSectionProvider` | settings screens the host renders: record lists, forms, buttons, personal screens |
| `ai.octryx.capisco.moduleapi.messaging` | (host services) | `MessagingHost`: conversations, outbox, triggers, settings, module records, secret sealing, egress policy, variables, users; `SettingField` forms |

Rules every contribution follows:

- Ids are lowercase words joined by dots or dashes; an invalid or taken id is left out, never a reason to stop the
  host.
- Secrets are never settings: a `SECRET` field holds a variable reference (`${NAME}`) that the host resolves on use.
- Conversation access goes through `ConversationGateway` only, which keeps every call inside the tenant and workspace
  of the account it is made for; internal entries never reach a module's outgoing history.
- Retries, leases and the uncertain delivery state belong to the host; a channel reports what it knows per recipient.
- A module's own connections go through `MessagingHost.network()`, the installation's egress policy; credentials it
  must keep are sealed with `secrets()`.

The full guide with examples is `docs/modules.md` in the Capisco repository. The API is built and tested with the
backend (`cd backend && ./gradlew test`); publish it locally with `./gradlew :capisco-module-api:publishToMavenLocal`.
