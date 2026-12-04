package ai.octryx.capisco.moduleapi.connector;

import java.util.Map;

/**
 * Call arguments of one operation: declared, validated parameters only.
 *
 * @param limit the most rows the caller takes
 * @param host  true for a trusted server component of the host (no signed-in user), never for a person's request
 */
public record ConnectorCall(ConnectorTarget target, Map<String, String> params, int limit, boolean host) {

    /** A call on behalf of the current user. */
    public ConnectorCall(ConnectorTarget target, Map<String, String> params, int limit) {
        this(target, params, limit, false);
    }
}
