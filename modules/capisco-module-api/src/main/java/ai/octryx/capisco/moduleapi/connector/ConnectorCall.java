package ai.octryx.capisco.moduleapi.connector;

import java.util.Map;

/**
 * Call arguments of one operation: declared, validated parameters only.
 *
 * @param limit  the most rows the caller takes
 * @param host   true for a trusted server component of the host (no signed-in user), never for a person's request
 * @param caller the signed-in user the call acts for, set by the host (never by a parameter); null for host calls.
 *               An operation that acts on "the caller's own" resource uses this, not a user parameter.
 */
public record ConnectorCall(ConnectorTarget target, Map<String, String> params, int limit, boolean host, String caller) {

    /** A call without a known user (as before {@code caller} existed). */
    public ConnectorCall(ConnectorTarget target, Map<String, String> params, int limit, boolean host) {
        this(target, params, limit, host, null);
    }

    /** A call on behalf of the current user, without naming them. */
    public ConnectorCall(ConnectorTarget target, Map<String, String> params, int limit) {
        this(target, params, limit, false, null);
    }
}
