package ai.octryx.capisco.connector;

/** Where connector WRITE calls are recorded (the audit trail in production, a list in tests). */
@FunctionalInterface
public interface ConnectorAudit {

    /** {@code details} carries target and parameter NAMES only - values may be personal or secret. */
    void record(String action, String operationId, String details);
}
