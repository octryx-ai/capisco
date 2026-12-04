package ai.octryx.capisco.moduleapi.connector;

import java.util.List;

/**
 * Entry point of a module that contributes connector types, named in {@code META-INF/services} and loaded with
 * {@link java.util.ServiceLoader} (public no-argument constructor) once at start. A provider that throws, or a
 * connector whose id is invalid or taken, is logged and left out without stopping the host.
 */
public interface ConnectorProvider {

    List<Connector> connectors(ConnectorHost host);
}
