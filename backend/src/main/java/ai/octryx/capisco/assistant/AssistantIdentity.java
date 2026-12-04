package ai.octryx.capisco.assistant;

import ai.octryx.capisco.tenant.TenantContextService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.TreeSet;

@Component
public class AssistantIdentity {
    private final TenantContextService tenants;
    private AssistantAccess access;
    private AssistantDataPolicy dataPolicy;
    private AssistantDataPolicyScope dataPolicyScope;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setDataPolicyScope(AssistantDataPolicyScope scope) {
        dataPolicyScope = scope;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setDataPolicy(AssistantDataPolicy policy) {
        dataPolicy = policy;
    }

    @org.springframework.beans.factory.annotation.Autowired
    public void setAccess(AssistantAccess access) {
        this.access = access;
    }

    public void requireAccess() {
        authentication();
        if (access != null) access.requireAccess();
    }

    public String selectModel(String requested) {
        authentication();
        return access == null
                ? AssistantModelCatalog.model(requested == null ? "default" : requested).alias()
                : access.select(requested);
    }

    public <T> T permitted(String model, String expected, java.util.function.Supplier<T> action) {
        authentication();
        return access == null
                ? checked(expected, action)
                : access.permitted(model, () -> requireScope(expected), action);
    }

    private <T> T checked(String scope, java.util.function.Supplier<T> action) {
        requireScope(scope);
        return action.get();
    }

    public AssistantIdentity(TenantContextService tenants) {
        this.tenants = tenants;
    }

    public Authentication authentication() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a == null
                || !a.isAuthenticated()
                || "anonymousUser".equals(a.getPrincipal())
                || a.getName().isBlank())
            throw new AccessDeniedException("assistant.identityRequired");
        var user =
                tenants.getCurrentUser()
                        .orElseThrow(() -> new AccessDeniedException("assistant.identityRequired"));
        if (!user.isActive()) throw new AccessDeniedException("assistant.identityRequired");
        var persisted = new java.util.HashSet<String>();
        user.getRoles().forEach(r -> persisted.add(r.replaceFirst("^ROLE_", "")));
        for (var authority : a.getAuthorities()) {
            String role = authority.getAuthority().replaceFirst("^ROLE_", "");
            if (!role.startsWith("FACTOR_") && !persisted.contains(role))
                throw new AccessDeniedException("assistant.scopeChanged");
        }
        return a;
    }

    public String owner() {
        return authentication().getName();
    }

    public boolean admin() {
        return authentication().getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    public String scope() {
        var a = authentication();
        var roles = new TreeSet<String>();
        a.getAuthorities().forEach(r -> roles.add(r.getAuthority()));
        var t = tenants.visibleTenantScope();
        String raw =
                a.getName()
                        + "|"
                        + roles
                        + "|"
                        + new TreeSet<>(tenants.currentGroupIds())
                        + "|"
                        + t.unrestricted()
                        + "|"
                        + new TreeSet<>(t.tenantIds());
        // Include the current DB roles too: a captured async Authentication cannot keep revoked
        // privileges.
        raw += "|policy=" + (access == null ? 0 : access.scopeToken());
        raw +=
                "|dataPolicy="
                        + (dataPolicy == null
                                ? ""
                                : dataPolicyScope == null
                                        ? dataPolicy.scopeToken()
                                        : dataPolicyScope.token(dataPolicy.scopeToken()));
        raw += "|userId=" + tenants.getCurrentUser().map(u -> u.getId()).orElse(null);
        raw +=
                "|"
                        + tenants.getCurrentUser()
                                .map(u -> u.getRoles().stream().sorted().toList())
                                .orElse(java.util.List.of());
        try {
            return java.util.HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public void requireScope(String expected) {
        if (!scope().equals(expected)) throw new AccessDeniedException("assistant.scopeChanged");
    }
}
