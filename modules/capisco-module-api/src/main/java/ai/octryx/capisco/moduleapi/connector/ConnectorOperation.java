package ai.octryx.capisco.moduleapi.connector;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * One thing a connector can do on a target: READ returns rows, WRITE a small result map.
 * Parameters arrive validated against {@link #params()}; the operation still checks its own value formats.
 */
public interface ConnectorOperation {

    /** Lowercase letters, digits and dashes; unique per connector across all targets. */
    String id();

    OperationKind kind();

    /** English text or an i18n key. */
    String label();

    /** English text or an i18n key; empty when there is nothing to add. */
    default String description() {
        return "";
    }

    List<ConnectorParam> params();

    /**
     * Parameters whose value must be the one the published page holds, word for word (e.g. a query text): a viewer
     * without EDIT on the page cannot send another value. Empty by default.
     */
    default Set<String> pinnedParams() {
        return Set.of();
    }

    /** Result columns of a READ operation; empty for WRITE. */
    List<ConnectorColumn> columns();

    default ConnectorRows read(ConnectorCall call) {
        throw new UnsupportedOperationException("Not a read operation");
    }

    default Map<String, Object> write(ConnectorCall call) {
        throw new UnsupportedOperationException("Not a write operation");
    }
}
