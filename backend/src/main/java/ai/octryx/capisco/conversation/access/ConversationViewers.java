package ai.octryx.capisco.conversation.access;

import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/** Builds the {@link ConversationViewer} of the signed-in user from the session, never from what the client claims. */
@Service
public class ConversationViewers {

    private final TenantContextService tenants;
    private final WorkspaceAccess workspaces;
    private final WorkspaceOwnership ownership;
    private final AppBuilderPageAccessService pages;
    private final Set<String> externalRoles;

    public ConversationViewers(TenantContextService tenants, WorkspaceAccess workspaces, WorkspaceOwnership ownership,
                               AppBuilderPageAccessService pages,
                               @Value("${app.conversations.external-roles:EXTERNAL}") String externalRoles) {
        this.tenants = tenants;
        this.workspaces = workspaces;
        this.ownership = ownership;
        this.pages = pages;
        this.externalRoles = Arrays.stream(externalRoles.split(","))
                .map(r -> r.trim().replaceFirst("(?i)^ROLE_", "").toUpperCase(Locale.ROOT))
                .filter(r -> !r.isEmpty()).collect(Collectors.toUnmodifiableSet());
    }

    /** The current user, reading through {@code pageId} when given; a page they may not open is refused. */
    public ConversationViewer current(Long pageId) {
        String username = tenants.getCurrentUsername();
        if (username == null) throw new AccessDeniedException("conversation.signInRequired");
        boolean viaPage = false;
        Long pageWorkspace = null;
        if (pageId != null) {
            if (!pages.can(pageId, Permission.VIEW)) throw new AccessDeniedException("conversation.pageNotAllowed");
            viaPage = true;
            pageWorkspace = ownership.workspaceOfPage(pageId);
        }
        String address = tenants.getCurrentUser().map(User::getEmail).orElse(null);
        return new ConversationViewer(username, address, workspaces.isAdmin(), false, holdsExternalRole(),
                workspaces.builderWorkspaces(), viaPage, pageWorkspace, visibleTenants());
    }

    /**
     * Another user as a reader, from their stored roles, workspaces, tenants and page rights, without touching the
     * current session; an inactive user reads nothing.
     */
    public ConversationViewer forUser(User user, Long pageId) {
        Set<String> roles = new HashSet<>();
        if (user.getRoles() != null) {
            user.getRoles().forEach(r -> roles.add(r.replaceFirst("(?i)^ROLE_", "").toUpperCase(Locale.ROOT)));
        }
        boolean external = roles.stream().anyMatch(externalRoles::contains);
        boolean viaPage = pageId != null && pages.canForUser(pageId, Permission.VIEW, user);
        TenantScopeSnapshot scope = tenants.scopeOf(user);
        Optional<Set<Long>> visible = scope.unrestricted() ? Optional.empty() : Optional.of(Set.copyOf(scope.tenantIds()));
        return new ConversationViewer(user.getUsername(), user.getEmail(), user.isActive() && roles.contains("ADMIN"),
                false, external, user.isActive() ? workspaces.builderWorkspacesOf(user.getUsername()) : Set.of(),
                viaPage, viaPage ? ownership.workspaceOfPage(pageId) : null, user.isActive() ? visible : Optional.of(Set.of()));
    }

    /** The tenant a conversation created by the current user belongs to. */
    public Long ownTenant() {
        return tenants.getCurrentTenantId();
    }

    private Optional<Set<Long>> visibleTenants() {
        try {
            return tenants.visibleTenantIds();
        } catch (AccessDeniedException noScope) {
            return Optional.of(Set.of());
        }
    }

    private boolean holdsExternalRole() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) return false;
        return auth.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                .map(a -> a.replaceFirst("^ROLE_", "").toUpperCase(Locale.ROOT))
                .anyMatch(externalRoles::contains);
    }
}
