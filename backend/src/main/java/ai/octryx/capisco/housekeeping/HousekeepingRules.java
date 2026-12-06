package ai.octryx.capisco.housekeeping;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * The tables that grow, named in one place; defaults lean long because a short period loses evidence.
 * The older sweeps (access logs, query logs, workflow events, approvals) are not moved here yet.
 */
@Configuration
public class HousekeepingRules {

    /**
     * Undo scripts for data changes made through the workbench.
     *
     * <p>Ninety days because an undo script is only worth having while somebody
     * might still want it, and worth nothing at all once the row it would
     * restore has been changed twice more.
     */
    @Bean
    public HousekeepingRule dataUndoRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "data-undo", "Data undo scripts",
                "The scripts written before a data change, so it can be put back. Useful while"
                        + " somebody might still want it; worth little once the row has moved on.",
                "data_undo", "taken_at", 90, 7);
    }

    /** Schema plan runs: what was applied to a database, and when. */
    @Bean
    public HousekeepingRule schemaModelRunRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "schema-model-runs", "Schema plan runs",
                "The record of applied schema plans. Kept long: it is the answer to 'when did"
                        + " this column appear', and that question is asked years later.",
                "schema_model_run", "started_at", 730, 90);
    }

    /** Finished workflow jobs, by {@code completed_at}, which is null for unfinished jobs so they never match. */
    @Bean
    public HousekeepingRule workflowJobRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "workflow-jobs", "Finished workflow jobs",
                "Jobs that have completed. A job still running or waiting has no completion"
                        + " time and is never touched, however old it is.",
                "workflow_jobs", "completed_at", 60, 7);
    }

    /** Workflow executions: the step-by-step record of a run. */
    @Bean
    public HousekeepingRule workflowExecutionRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "workflow-executions", "Workflow executions",
                "The step-by-step record of what a workflow did. The detail that explains a"
                        + " failure - and the reason this table grows fastest under load.",
                "workflow_executions", "started_at", 90, 14);
    }

    /**
     * Cluster once-only markers, which carry their own {@code expires_at} and are meaningless after it. Seven days is
     * generous for a row that only stops a second pod doing something twice within minutes.
     */
    @Bean
    public HousekeepingRule sharedOnceRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "shared-once", "Cluster once-only markers",
                "Short-lived markers that stop two pods doing the same thing twice. They carry"
                        + " their own expiry and mean nothing after it.",
                "shared_once", "expires_at", 7, 1);
    }

    /** Finished ontology detection runs; the editor only shows the latest one of a workspace. */
    @Bean
    public HousekeepingRule ontologyDetectionJobRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "ontology-detection-jobs", "Ontology detection runs",
                "Finished detection runs with their counts. The editor shows only the latest run of a"
                        + " workspace; a run still going is never removed.",
                "ontology_detection_jobs", "started_at", 90, 7, "state <> 'RUNNING'");
    }

    /* ------------------------------------------- taken over from their own timers */

    /** Finished workflow events, kept for thirteen months so a month is comparable with itself a year later. */
    @Bean
    public HousekeepingRule workflowEventRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "workflow-events", "Workflow events",
                "Events that have been sent, failed or been cancelled. One still waiting is"
                        + " never removed, however old it is. Thirteen months, so the same"
                        + " month can be compared with itself a year later.",
                "workflow_events", "triggered_at", 395, 30,
                "status IN ('SENT', 'FAILED', 'CANCELLED')");
    }

    /**
     * Approvals that have been answered.
     *
     * <p>By {@code completed_at}, which is null while somebody still owes an
     * answer - so an open approval cannot match this at any age.
     */
    @Bean
    public HousekeepingRule approvalRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "approvals", "Answered approvals",
                "Approvals that were approved, rejected or expired. One still waiting for an"
                        + " answer has no completion time and is never touched.",
                "workflow_approvals", "completed_at", 395, 30,
                "status IN ('APPROVED', 'REJECTED', 'EXPIRED')");
    }

    /** The technical access log, ninety days; the audit trail is a different table with a sealed rule. */
    @Bean
    public HousekeepingRule accessLogRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "access-log", "Access log (technical)",
                "Every call the platform served, with who made it and how long it took. Not"
                        + " the audit trail - that is sealed and kept separately.",
                "audit_logs", "timestamp", 90, 7);
    }

    /** Query monitor history: what ran against which data source. */
    @Bean
    public HousekeepingRule queryLogRule(JdbcTemplate jdbc) {
        return new DatedTableRule(jdbc, "query-logs", "Query monitor history",
                "What ran against which data source, how long it took and whether it was"
                        + " cancelled. The basis of the slow-query work, and it grows per query.",
                "query_logs", "executed_at", 14, 3);
    }
}
