package ai.octryx.capisco.conversation.access;

import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

/** Readers from the stored users: their roles, groups, workspaces, tenants and page rights. */
@Component
public class UserConversationReaders implements ConversationReaders {

    private final UserRepository users;
    private final ConversationViewers viewers;
    private final TenantContextService tenants;

    public UserConversationReaders(UserRepository users, ConversationViewers viewers, TenantContextService tenants) {
        this.users = users;
        this.viewers = viewers;
        this.tenants = tenants;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ConversationViewer> reader(String username, Long pageId) {
        if (username == null || username.isBlank()) return Optional.empty();
        return users.findWithGroupsByUsername(username.strip()).filter(User::isActive)
                .map(u -> viewers.forUser(u, pageId));
    }

    @Override
    @Transactional(readOnly = true)
    public Long notificationTenant(String username, Long conversationTenant) {
        return users.findWithGroupsByUsername(username).map(u -> conversationTenant != null
                && tenants.scopeOf(u).includes(conversationTenant) ? conversationTenant : u.getAssignedTenantId())
                .orElse(null);
    }
}
