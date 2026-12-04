package ai.octryx.capisco.moduleapi.connector;

import java.util.List;
import java.util.Set;

/**
 * A kind of system Capisco can talk to; see the package description for how a module contributes one.
 * READ operations become data providers and WRITE operations page actions and workflow targets, named {@code connector.<target>.<operation>}.
 */
public interface Connector {

    /** Lowercase letters and digits, unique in the installation, e.g. {@code rest}. */
    String id();

    /** English text or an i18n key, shown in the admin catalogue. */
    String label();

    /** The logins a target of this type may use; the host refuses a target with any other. */
    Set<AuthMode> authModes();

    /**
     * The operations this connector offers on one configured target. Called when the target is loaded; a
     * configuration error throws {@link ConnectorException} and only that target is left out.
     */
    List<ConnectorOperation> operations(ConnectorTarget target);

    /**
     * Operations a connector brings itself: the admin only switches them on per registration
     * ({@code operations = [{"id": ...}]}). Empty for connectors whose operations are configured (REST).
     */
    default List<FixedOperation> fixedOperations() {
        return List.of();
    }

    /** @param label English text or an i18n key */
    record FixedOperation(String id, OperationKind kind, String label) {}
}
