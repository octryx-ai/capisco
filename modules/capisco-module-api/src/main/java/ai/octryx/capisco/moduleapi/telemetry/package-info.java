/**
 * Telemetry sources for monitoring pages: logs, traces, service edges and metrics in shapes every widget reads,
 * whichever source holds them. The core reads datasets (e.g. ClickHouse with the OpenTelemetry tables); modules add
 * sources by making their connector a {@link ai.octryx.capisco.moduleapi.telemetry.TelemetryConnector}.
 */
package ai.octryx.capisco.moduleapi.telemetry;
