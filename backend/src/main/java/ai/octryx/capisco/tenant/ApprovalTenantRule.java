package ai.octryx.capisco.tenant;

import java.util.Optional;
import java.util.Set;
import java.util.function.LongSupplier;

/**
 * The tenant part of who sees and decides an approval. Only a run held to tenants carries tenant-scoped data, so only
 * then must the decider cover those tenants; otherwise the approver role and workspace membership decide.
 */
public final class ApprovalTenantRule {

    /** VISIBLE without further checks, HIDDEN, or MEMBERS: visible to approvers who belong to the workspace. */
    public enum Reach { VISIBLE, HIDDEN, MEMBERS }

    private ApprovalTenantRule() {
    }

    /**
     * @param mine        the decider's visible tenant ids, empty = every tenant, null = no tenant assigned
     * @param run         the tenants the run (or the requester) could address
     * @param tenantCount how many tenants the installation has, asked only for an unrestricted run
     */
    public static Reach reach(Optional<Set<Long>> mine, TenantScopeSnapshot run, LongSupplier tenantCount) {
        if (mine != null && mine.isEmpty()) return Reach.VISIBLE;
        if (!run.unrestricted() && !run.tenantIds().isEmpty()) {
            return mine != null && mine.get().containsAll(run.tenantIds()) ? Reach.VISIBLE : Reach.HIDDEN;
        }
        if (run.unrestricted() && tenantCount.getAsLong() > 1) return Reach.HIDDEN;
        return Reach.MEMBERS;
    }
}
