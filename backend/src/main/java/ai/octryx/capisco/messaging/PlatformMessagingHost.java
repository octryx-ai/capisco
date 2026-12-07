package ai.octryx.capisco.messaging;

import ai.octryx.capisco.workspace.AppWorkspace;
import ai.octryx.capisco.workspace.AppWorkspaceRepository;
import ai.octryx.capisco.connector.ConnectorRegistry;
import ai.octryx.capisco.messaging.records.ModuleRecordStore;
import ai.octryx.capisco.moduleapi.messaging.ConversationGateway;
import ai.octryx.capisco.moduleapi.messaging.MessagingHost;
import ai.octryx.capisco.moduleapi.messaging.ModuleRecords;
import ai.octryx.capisco.moduleapi.messaging.NetworkAccess;
import ai.octryx.capisco.moduleapi.messaging.OutboxGateway;
import ai.octryx.capisco.moduleapi.messaging.SecretSeal;
import ai.octryx.capisco.moduleapi.messaging.TriggerGateway;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.moduleapi.inbound.AccountSummary;
import ai.octryx.capisco.moduleapi.messaging.UserInfo;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.util.SecretEncryption;
import org.springframework.transaction.annotation.Transactional;
import ai.octryx.capisco.outbox.OutboxService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * The host as messaging modules see it. Collaborators are looked up on use, so providers can be loaded while the
 * conversation, outbox and workflow services are still being wired.
 */
@Component
public class PlatformMessagingHost implements MessagingHost {

    private static final Pattern SETTING = Pattern.compile("[a-z][a-z0-9-]*(\\.[a-z][a-z0-9-]*)*");
    private static final String PREFIX = "app.messaging.";

    private final ObjectProvider<ConversationGateway> conversations;
    private final ObjectProvider<OutboxService> outbox;
    private final ObjectProvider<TriggerGateway> triggers;
    private final Environment environment;
    private ObjectProvider<WorkspaceWorkflowHooks> workspaceHooks;
    private ObjectProvider<ai.octryx.capisco.workflow.event.WorkspaceEvents> workspaceEvents;
    private final ObjectProvider<ModuleRecordStore> records;
    private final ObjectProvider<SecretEncryption> encryption;
    private final ObjectProvider<ConnectorRegistry> connectors;
    private final ObjectProvider<EnvironmentVariableService> variables;
    private final ObjectProvider<UserRepository> users;
    private final ObjectProvider<InboundAccountRepository> accounts;
    private final ObjectProvider<AppWorkspaceRepository> workspaces;

    public PlatformMessagingHost(ObjectProvider<ConversationGateway> conversations, ObjectProvider<OutboxService> outbox,
                                 ObjectProvider<TriggerGateway> triggers, Environment environment,
                                 ObjectProvider<ModuleRecordStore> records, ObjectProvider<SecretEncryption> encryption,
                                 ObjectProvider<ConnectorRegistry> connectors,
                                 ObjectProvider<EnvironmentVariableService> variables, ObjectProvider<UserRepository> users,
                                 ObjectProvider<InboundAccountRepository> accounts,
                                 ObjectProvider<AppWorkspaceRepository> workspaces) {
        this.conversations = conversations;
        this.outbox = outbox;
        this.triggers = triggers;
        this.environment = environment;
        this.records = records;
        this.encryption = encryption;
        this.connectors = connectors;
        this.variables = variables;
        this.users = users;
        this.accounts = accounts;
        this.workspaces = workspaces;
    }

    @Override
    public ConversationGateway conversations() {
        return conversations.getObject();
    }

    @Override
    public OutboxGateway outbox() {
        return (channel, key, payload, recipients, sourceEntryId) -> outbox.getObject().enqueue(
                new OutboxService.Request(null, channel, key, payload, recipients, sourceEntryId, "module"));
    }

    @Autowired
    void setWorkspaceHooks(ObjectProvider<WorkspaceWorkflowHooks> workspaceHooks) {
        this.workspaceHooks = workspaceHooks;
    }

    @Autowired
    void setWorkspaceEvents(ObjectProvider<ai.octryx.capisco.workflow.event.WorkspaceEvents> workspaceEvents) {
        this.workspaceEvents = workspaceEvents;
    }

    @Override
    public TriggerGateway triggers() {
        TriggerGateway inbound = triggers.getObject();
        WorkspaceWorkflowHooks hooks = workspaceHooks == null ? null : workspaceHooks.getIfAvailable();
        var events = workspaceEvents == null ? null : workspaceEvents.getIfAvailable();
        if (hooks == null) return inbound;
        return new TriggerGateway() {
            @Override
            public int fire(String type, long accountId, Map<String, Object> input, String key) {
                return inbound.fire(type, accountId, input, key);
            }

            @Override
            public List<Map<String, Object>> runWorkspaceHook(String type, long workspace, Map<String, Object> input,
                                                              Duration timeout) {
                return hooks.run(type, workspace, input, timeout);
            }

            @Override
            public boolean insideWorkspaceHook() {
                return hooks.inside();
            }

            @Override
            public void publishWorkspaceEvent(String type, long workspace, Map<String, Object> payload, String key) {
                if (events != null) events.publish(type, workspace, payload, key);
            }
        };
    }

    @Override
    public ModuleRecords records() {
        return records.getObject();
    }

    @Override
    public SecretSeal secrets() {
        return new SecretSeal() {
            @Override
            public String seal(String plain) {
                String sealed = encryption.getObject().encrypt(plain);
                if (sealed == null) throw new IllegalStateException("The value could not be encrypted");
                return sealed;
            }

            @Override
            public Optional<String> open(String sealed) {
                return Optional.ofNullable(sealed == null ? null : encryption.getObject().decrypt(sealed));
            }
        };
    }

    @Override
    public NetworkAccess network() {
        return new HostNetworkAccess(() -> connectors.getObject().policy());
    }

    @Override
    public String resolveVariables(String text) {
        return text == null ? null : variables.getObject().resolve(text);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<UserInfo> user(String username) {
        UserRepository repository = users.getIfAvailable();
        if (repository == null || username == null || username.isBlank()) return Optional.empty();
        return repository.findWithGroupsByUsername(username.strip()).filter(User::isActive).map(u -> {
            String name = String.join(" ", java.util.stream.Stream.of(u.getFirstName(), u.getLastName())
                    .filter(p -> p != null && !p.isBlank()).toList());
            return new UserInfo(u.getUsername(), name.isBlank() ? u.getUsername() : name, u.getEmail(),
                    u.getGroups().stream().map(g -> g.getName()).sorted().toList());
        });
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<String> workspaceName(long id) {
        AppWorkspaceRepository repository = workspaces.getIfAvailable();
        return repository == null ? Optional.empty() : repository.findById(id).map(AppWorkspace::getName);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AccountSummary> inboundAccounts(String adapterType) {
        InboundAccountRepository repository = accounts.getIfAvailable();
        if (repository == null || adapterType == null || adapterType.isBlank()) return List.of();
        return repository.findByAdapterTypeOrderByIdAsc(adapterType.strip()).stream()
                .map(a -> new AccountSummary(a.getId(), a.getName(), a.getTenantId(), a.getWorkspaceId(), a.isEnabled()))
                .toList();
    }

    @Override
    public Optional<String> setting(String name) {
        if (name == null || !SETTING.matcher(name).matches()) return Optional.empty();
        return Optional.ofNullable(environment.getProperty(PREFIX + name)).filter(v -> !v.isBlank());
    }
}
