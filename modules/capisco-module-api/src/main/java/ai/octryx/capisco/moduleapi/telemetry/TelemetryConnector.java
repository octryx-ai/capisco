package ai.octryx.capisco.moduleapi.telemetry;

import ai.octryx.capisco.moduleapi.connector.ConnectorTarget;

/**
 * Implemented by a {@link ai.octryx.capisco.moduleapi.connector.Connector} whose targets are telemetry sources (Loki,
 * Tempo, Prometheus, Elasticsearch ...). A registered target of such a connector can then feed the log, trace and
 * metric widgets, named by its target name; the reader reaches the source only through the target.
 */
public interface TelemetryConnector {

    /** A reader for one registered target, for the current caller. */
    TelemetryReader telemetry(ConnectorTarget target);
}
