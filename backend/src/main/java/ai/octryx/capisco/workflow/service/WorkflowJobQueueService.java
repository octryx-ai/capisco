package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.instance.JobClaim;
import ai.octryx.capisco.workflow.engine.WorkflowGraphEngine;
import ai.octryx.capisco.workflow.model.JobStatus;
import ai.octryx.capisco.workflow.model.TimerMode;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.model.WorkflowJob;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import ai.octryx.capisco.workflow.repository.WorkflowJobRepository;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.repository.WorkflowVersionRepository;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Persistent queue of timer jobs: schedules them with a snapshot of the workflow version and runs them when due.
 */
@Service
@Transactional
public class WorkflowJobQueueService {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowJobQueueService.class);

    private final WorkflowJobRepository jobRepository;
    private final WorkflowVersionRepository versionRepository;
    private final ObjectMapper objectMapper;
    private final WorkflowJobRunner runner;

    @Autowired(required = false)
    @Lazy
    private WorkflowService workflowServiceForHistory;

    /** Stops this process from picking a job up twice; the {@link JobClaim} guards across processes. */
    private final Set<String> executingJobs = ConcurrentHashMap.newKeySet();

    @Autowired
    private InstanceRole instanceRole;

    @Autowired
    private JobClaim jobClaim;

    @Autowired
    public WorkflowJobQueueService(WorkflowJobRepository jobRepository,
                                   WorkflowRepository workflowRepository,
                                   WorkflowVersionRepository versionRepository,
                                   WorkflowExecutionService workflowExecutionService,
                                   @Lazy WorkflowGraphEngine graphEngine) {
        this.jobRepository = jobRepository;
        this.versionRepository = versionRepository;
        this.objectMapper = new ObjectMapper();
        this.objectMapper.registerModule(new JavaTimeModule());
        this.runner = new WorkflowJobRunner(jobRepository, graphEngine,
                () -> workflowServiceForHistory, this::scheduleRecurringFollowUp);
    }

    public WorkflowJob scheduleJob(Long workflowId, Integer workflowVersion, String nodeId,
                                   Map<String, Object> inputData, Map<String, Object> contextData,
                                   LocalDateTime scheduledTime, TimerMode timerMode,
                                   Map<String, Object> timerConfig, String createdBy) {
        logger.info("Scheduling {} job for workflow {} version {} node {} at {}",
                timerMode, workflowId, workflowVersion, nodeId, scheduledTime);
        try {
            WorkflowVersion exactVersion = versionRepository
                    .findByWorkflowIdAndVersion(workflowId, workflowVersion)
                    .orElseThrow(() -> new EntityNotFoundException(
                            "Workflow version not found: " + workflowId + ":" + workflowVersion));
            Workflow workflow = exactVersion.getWorkflow();

            WorkflowJob job = new WorkflowJob();
            job.setJobId(UUID.randomUUID().toString());
            job.setWorkflowId(workflowId);
            job.setWorkflowVersion(workflowVersion);
            job.setWorkflowCurrentVersionAtCreation(workflow.getCurrentVersion());
            job.setNodeId(nodeId);
            job.setInputData(inputData);
            job.setContextData(contextData);
            job.setScheduledTime(scheduledTime);
            job.setTimerMode(timerMode);
            job.setCurrentNodeData(timerConfig);
            job.setCreatedBy(createdBy);
            Integer priority = (Integer) timerConfig.getOrDefault("priority", 5);
            job.setPriority(Math.max(1, Math.min(10, priority)));
            job.setTimeoutMinutes((Integer) timerConfig.getOrDefault("timeoutMinutes", 1440));
            job.setMaxRetries((Integer) timerConfig.getOrDefault("maxRetries", 3));

            WorkflowJobSnapshots.capture(job, exactVersion, objectMapper);

            WorkflowJob savedJob = jobRepository.save(job);
            logger.info("Created workflow job {} for execution at {} (version drift: {})",
                    savedJob.getJobId(), scheduledTime, savedJob.hasVersionDrift());
            return savedJob;
        } catch (Exception e) {
            logger.error("Failed to schedule workflow job: {}", e.getMessage(), e);
            throw new RuntimeException("Failed to schedule job", e);
        }
    }

    /** Runs on every instance; each due job is claimed individually so the work spreads across the cluster. */
    @Scheduled(fixedDelay = 30000)
    public void processScheduledJobs() {
        if (!instanceRole.runsJobs()) {
            return;
        }
        List<WorkflowJob> readyJobs = jobRepository.findJobsReadyForExecution(LocalDateTime.now(),
                List.of(JobStatus.SCHEDULED, JobStatus.RETRY_SCHEDULED));
        if (!readyJobs.isEmpty()) {
            logger.debug("Found {} jobs ready for execution", readyJobs.size());
            for (WorkflowJob job : readyJobs) {
                processClaimed(job);
            }
        }
    }

    private void processClaimed(WorkflowJob job) {
        String jobId = job.getJobId();
        if (!executingJobs.add(jobId)) {
            logger.debug("Job {} is already being executed, skipping", jobId);
            return;
        }
        if (!jobClaim.claim(jobId)) {
            logger.debug("Job {} belongs to another instance", jobId);
            executingJobs.remove(jobId);
            return;
        }
        try {
            runner.process(job);
        } finally {
            executingJobs.remove(jobId);
            jobClaim.release(jobId);
        }
    }

    public boolean cancelJob(String jobId, String cancelledBy) {
        Optional<WorkflowJob> jobOpt = jobRepository.findByJobId(jobId);
        if (jobOpt.isPresent() && jobOpt.get().getStatus().canExecute()) {
            WorkflowJob job = jobOpt.get();
            job.setStatus(JobStatus.CANCELLED);
            job.setCompletedAt(LocalDateTime.now());
            job.setErrorMessage("Cancelled by " + cancelledBy);
            jobRepository.save(job);
            logger.info("Job {} cancelled by {}", jobId, cancelledBy);
            return true;
        }
        return false;
    }

    public Map<String, Object> getQueueStats() {
        Object[] stats = jobRepository.getQueueStatistics();
        if (stats == null || stats.length == 0) {
            return Collections.emptyMap();
        }
        Object[] row = (Object[]) stats[0];
        Map<String, Object> result = new HashMap<>();
        result.put("total", row[0]);
        result.put("scheduled", row[1]);
        result.put("running", row[2]);
        result.put("completed", row[3]);
        result.put("failed", row[4]);
        result.put("cancelled", row[5]);
        result.put("retryScheduled", row[6]);
        result.put("timestamp", LocalDateTime.now());
        return result;
    }

    /** Resets jobs that were running when the process stopped and reschedules recently missed ones. */
    @EventListener(ApplicationReadyEvent.class)
    public void recoverJobsOnStartup() {
        runner.recover();
    }

    /** Daily and recurring timers schedule their next run after a successful one. */
    private void scheduleRecurringFollowUp(WorkflowJob job) {
        try {
            Map<String, Object> config = job.getCurrentNodeData();
            LocalDateTime next = config == null ? null : RecurringTimerSchedule.nextRun(config);
            if (next != null) {
                WorkflowJob followUp = scheduleJob(job.getWorkflowId(), job.getWorkflowVersion(),
                        job.getNodeId(), job.getInputData(), job.getContextData(),
                        next, job.getTimerMode(), config, job.getCreatedBy());
                logger.info("Recurring timer: follow-up job {} scheduled for {}", followUp.getJobId(), next);
            }
        } catch (Exception e) {
            logger.error("The recurring follow-up run could not be scheduled: {}", e.getMessage());
        }
    }
}
