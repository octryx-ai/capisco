package ai.octryx.capisco.reports;

import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * The tenant facts the report module needs, in one place: the caller's reach (assigned + everything below, ADMIN and
 * ALL_TENANTS unrestricted - {@link TenantContextService}), the own tenant, names and the parent chain (a design
 * applies to a tenant and its sub-tenants). Methods are overridable so tests can set up a tree without a database.
 */
@Component
public class ReportTenants implements ReportParameters.TenantScope {

    private final TenantContextService context;
    private final TenantRepository tenants;

    public ReportTenants(TenantContextService context, TenantRepository tenants) {
        this.context = context;
        this.tenants = tenants;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Set<Long>> visibleTenantIds() {
        return context.visibleTenantIds();
    }

    @Override
    @Transactional(readOnly = true)
    public Long ownTenantId() {
        return context.getCurrentTenantId();
    }

    @Override
    @Transactional(readOnly = true)
    public String tenantName(Long id) {
        return id == null ? null : tenants.findById(id).map(Tenant::getName).orElse(null);
    }

    @Transactional(readOnly = true)
    public Long parentOf(Long id) {
        return id == null ? null : tenants.findById(id).map(Tenant::getParentId).orElse(null);
    }

    public boolean isAdmin() {
        return context.isCurrentUserAdmin();
    }

    public boolean exists(Long id) {
        return id != null && tenants.existsById(id);
    }

    /** The tenant and its ancestors, nearest first (cycle-safe, at most 64 levels). */
    public List<Long> selfAndAncestors(Long id) {
        List<Long> out = new ArrayList<>();
        Set<Long> seen = new HashSet<>();
        Long current = id;
        while (current != null && seen.add(current) && out.size() < 64) {
            out.add(current);
            current = parentOf(current);
        }
        return out;
    }

    /** May the caller see this tenant (downward only)? */
    public boolean canSee(Long id) {
        Optional<Set<Long>> visible = visibleTenantIds();
        return visible.isEmpty() || (id != null && visible.get().contains(id));
    }

    /**
     * Does a design of tenant {@code id} apply to something the caller sees - the tenant itself, or an ancestor of
     * one of the caller's tenants (its design is inherited downward)?
     */
    public boolean reachesDesignOf(Long id) {
        Optional<Set<Long>> visible = visibleTenantIds();
        if (visible.isEmpty() || id == null) return true;
        if (visible.get().contains(id)) return true;
        for (Long v : visible.get()) {
            Long parent = parentOf(v);
            if (parent != null && visible.get().contains(parent)) continue; // not a root of the visible subtrees
            if (selfAndAncestors(v).contains(id)) return true;
        }
        return false;
    }
}
