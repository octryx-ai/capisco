package ai.octryx.capisco.tenant;

import java.util.function.Supplier;

/** The tenant scope of the workflow run on this thread, for runs that continue without a session. */
final class TenantRunScope {

    private static final ThreadLocal<TenantScopeSnapshot> RUN_SCOPE = new ThreadLocal<>();

    private TenantRunScope() {
    }

    /** Runs {@code body} with the given restricted scope; an unrestricted or empty scope clears it. */
    static <T> T with(TenantScopeSnapshot scope, Supplier<T> body) {
        TenantScopeSnapshot previous = RUN_SCOPE.get();
        if (scope != null && !scope.unrestricted() && !scope.tenantIds().isEmpty()) {
            RUN_SCOPE.set(scope);
        } else {
            RUN_SCOPE.remove();
        }
        try {
            return body.get();
        } finally {
            if (previous != null) RUN_SCOPE.set(previous); else RUN_SCOPE.remove();
        }
    }

    static TenantScopeSnapshot current() {
        return RUN_SCOPE.get();
    }
}
