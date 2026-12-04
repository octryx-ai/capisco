package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.workflow.engine.WorkflowGraphEngine;
import ai.octryx.capisco.workflow.model.JobStatus;
import ai.octryx.capisco.workflow.model.WorkflowJob;
import ai.octryx.capisco.workflow.repository.WorkflowJobRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.function.Supplier;

/** Runs a claimed timer job from its version snapshot, with retries, timeouts and startup recovery. */
final class WorkflowJobRunner {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowJobRunner.class);

    private final WorkflowJobRepository jobRepository;
    private final WorkflowGraphEngine graphEngine;
    private final Supplier<WorkflowService> history;
    private final Consumer<WorkflowJob> onCompleted;

    WorkflowJobRunner(WorkflowJobRepository jobRepository, WorkflowGraphEngine graphEngine,
                      Supplier<WorkflowService> history, Consumer<WorkflowJob> onCompleted) {
        this.jobRepository = jobRepository;
        this.graphEngine = graphEngine;
        this.history = history;
        this.onCompleted = onCompleted;
    }

    void process(WorkflowJob job) {
        logger.info("Processing job {} (workflow {} version {}, mode: {})",
                job.getJobId(), job.getWorkflowId(), job.getWorkflowVersion(), job.getTimerMode());
        try {
            if (isTimedOut(job)) {
                failOnTimeout(job);
                return;
            }
            job.setStatus(JobStatus.RUNNING);
            job.setStartedAt(LocalDateTime.now());
            jobRepository.save(job);

            continueFromSnapshot(job);

            job.setStatus(JobStatus.COMPLETED);
            job.setCompletedAt(LocalDateTime.now());
            jobRepository.save(job);
            logger.info("Job {} completed successfully", job.getJobId());

            onCompleted.accept(job);
        } catch (Exception e) {
            logger.error("Job {} execution failed: {}", job.getJobId(), e.getMessage(), e);
            handleError(job, e);
        }
    }

    /** Resumes the workflow at the job's node (usually a timer) along its default output. */
    private void continueFromSnapshot(WorkflowJob job) {
        try {
            List<Map<String, Object>> nodes = job.getWorkflowNodesSnapshot();
            List<Map<String, Object>> edges = job.getWorkflowEdgesSnapshot();
            if (nodes == null || nodes.isEmpty()) {
                throw new IllegalStateException("Job has no workflow snapshot");
            }

            Map<String, Object> contextData = job.getContextData() != null
                    ? new HashMap<>(job.getContextData()) : new HashMap<>();
            if (!contextData.containsKey("input") && job.getInputData() != null) {
                contextData.put("input", job.getInputData());
            }

            String currentNodeId = job.getNodeId();
            logger.info("Job {} resuming workflow {} version {} from node {}",
                    job.getJobId(), job.getWorkflowId(), job.getWorkflowVersion(), currentNodeId);

            Map<String, Object> engineResult = graphEngine.resumeFromSuspension(
                    nodes, edges, currentNodeId, "output", contextData);

            WorkflowService workflowService = history.get();
            if (workflowService != null) {
                workflowService.recordResumeExecution(job.getWorkflowId(), job.getWorkflowVersion(),
                        engineResult, "resume-timer", currentNodeId, job.getCreatedBy());
            }
            if (Boolean.FALSE.equals(engineResult.get("success"))) {
                throw new RuntimeException("Workflow continuation failed: " + engineResult.get("error"));
            }
        } catch (Exception e) {
            logger.error("Failed to continue workflow from snapshot for job {}: {}", job.getJobId(), e.getMessage(), e);
            throw new RuntimeException("Workflow continuation failed", e);
        }
    }

    /** Retries with exponential backoff (2, 4, 8 minutes) until maxRetries, then fails the job. */
    private void handleError(WorkflowJob job, Exception error) {
        job.setErrorMessage(error.getMessage());
        job.setStackTrace(stackTrace(error));

        if (job.getRetryCount() < job.getMaxRetries()) {
            job.setRetryCount(job.getRetryCount() + 1);
            job.setStatus(JobStatus.RETRY_SCHEDULED);
            long delayMinutes = (long) Math.pow(2, job.getRetryCount());
            job.setScheduledTime(LocalDateTime.now().plusMinutes(delayMinutes));
            job.setStartedAt(null);
            logger.info("Job {} failed, scheduling retry {} in {} minutes",
                    job.getJobId(), job.getRetryCount(), delayMinutes);
        } else {
            job.setStatus(JobStatus.FAILED);
            job.setCompletedAt(LocalDateTime.now());
            logger.error("Job {} failed permanently after {} retries", job.getJobId(), job.getMaxRetries());
        }
        jobRepository.save(job);
    }

    private void failOnTimeout(WorkflowJob job) {
        job.setStatus(JobStatus.FAILED);
        job.setErrorMessage("Job execution timeout exceeded " + job.getTimeoutMinutes() + " minutes");
        job.setCompletedAt(LocalDateTime.now());
        jobRepository.save(job);
        logger.warn("Job {} timed out after {} minutes", job.getJobId(), job.getTimeoutMinutes());
    }

    private static boolean isTimedOut(WorkflowJob job) {
        if (job.getStartedAt() == null) {
            return false;
        }
        return ChronoUnit.MINUTES.between(job.getStartedAt(), LocalDateTime.now()) > job.getTimeoutMinutes();
    }

    void recover() {
        logger.info("Starting workflow job recovery after system restart...");
        try {
            LocalDateTime startupTime = LocalDateTime.now();
            List<WorkflowJob> runningJobs = jobRepository.findStaleRunningJobs(startupTime.minusMinutes(30));
            for (WorkflowJob job : runningJobs) {
                if (isTimedOut(job)) {
                    failOnTimeout(job);
                } else {
                    job.setStatus(JobStatus.SCHEDULED);
                    job.setStartedAt(null);
                    jobRepository.save(job);
                    logger.info("Reset running job {} back to scheduled", job.getJobId());
                }
            }

            List<WorkflowJob> missedJobs = jobRepository.findMissedJobs(startupTime.minusHours(1), startupTime);
            for (WorkflowJob job : missedJobs) {
                job.setScheduledTime(startupTime.plusMinutes(1));
                jobRepository.save(job);
                logger.info("Rescheduled missed job {} for immediate execution", job.getJobId());
            }
            logger.info("Job recovery completed: {} running jobs reset, {} missed jobs rescheduled",
                    runningJobs.size(), missedJobs.size());
        } catch (Exception e) {
            logger.error("Error during job recovery: {}", e.getMessage(), e);
        }
    }

    private static String stackTrace(Exception e) {
        StringWriter sw = new StringWriter();
        e.printStackTrace(new PrintWriter(sw));
        return sw.toString();
    }
}
