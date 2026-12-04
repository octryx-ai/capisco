package ai.octryx.capisco.tenant;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The tenants a workflow run may address, taken once on the thread that starts the run and carried
 * along with it, because a resumed run has no session to ask.
 */
public record TenantScopeSnapshot(boolean unrestricted, Set<Long> tenantIds) {

    /** Run context key: which kind of scope applies. */
    public static final String CONTEXT_KEY_KIND = "visibleTenantScope";
    /** Run context key: the ids of the visible tenants. */
    public static final String CONTEXT_KEY_IDS = "visibleTenantIds";

    private static final String KIND_ALL = "ALL";
    private static final String KIND_SUBTREE = "SUBTREE";

    public TenantScopeSnapshot {
        tenantIds = tenantIds == null ? Set.of() : Set.copyOf(tenantIds);
    }

    /** No restriction - an ADMIN, or a system run that processes all tenants. */
    public static TenantScopeSnapshot allTenants() {
        return new TenantScopeSnapshot(true, Set.of());
    }

    /** Exactly these tenants - the subtree of the assignment. */
    public static TenantScopeSnapshot of(Collection<Long> tenantIds) {
        return new TenantScopeSnapshot(false, new LinkedHashSet<>(tenantIds));
    }

    /** No tenant at all: whoever started the run may address nobody. */
    public static TenantScopeSnapshot nobody() {
        return new TenantScopeSnapshot(false, Set.of());
    }

    /**
     * Does the scope cover this tenant? A {@code null} tenant is never covered, not even by an
     * unrestricted scope.
     */
    public boolean includes(Long tenantId) {
        if (tenantId == null) {
            return false;
        }
        return unrestricted || tenantIds.contains(tenantId);
    }

    /** The entries this snapshot occupies in a run context. */
    public Map<String, Object> asContextEntries() {
        return Map.of(
                CONTEXT_KEY_KIND, unrestricted ? KIND_ALL : KIND_SUBTREE,
                CONTEXT_KEY_IDS, List.copyOf(tenantIds));
    }

    /** Read the snapshot back out of a run context or out of the metadata stored on an event. */
    public static TenantScopeSnapshot fromContext(Map<String, Object> context) {
        if (context == null) {
            return nobody();
        }
        if (KIND_ALL.equals(context.get(CONTEXT_KEY_KIND))) {
            return allTenants();
        }
        Object ids = context.get(CONTEXT_KEY_IDS);
        if (!(ids instanceof Collection<?> values)) {
            return nobody();
        }
        Set<Long> parsed = new LinkedHashSet<>();
        for (Object value : values) {
            if (value instanceof Number number) {
                parsed.add(number.longValue());
            } else if (value != null) {
                try {
                    parsed.add(Long.valueOf(value.toString().trim()));
                } catch (NumberFormatException notATenantId) {
                    // An unreadable id widens nothing - it is simply not in the set.
                }
            }
        }
        return of(parsed);
    }
}
