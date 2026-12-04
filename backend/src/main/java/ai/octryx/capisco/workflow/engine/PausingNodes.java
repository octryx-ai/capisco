package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.workflow.model.TimerMode;
import ai.octryx.capisco.workflow.service.WorkflowValueResolver;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.asString;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toInt;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toLong;

/** Nodes that suspend the run: event waits, scheduled timers and approvals. */
final class PausingNodes {

    private static final Logger logger = LoggerFactory.getLogger(PausingNodes.class);

    /** Delays up to this many milliseconds run inline; longer ones are scheduled as jobs. */
    private static final long MAX_INLINE_DELAY_MS = 30_000;

    private final EngineServices services;
    private final EngineJson json;

    PausingNodes(GraphRunner runner) {
        this.services = runner.services;
        this.json = runner.json;
    }

    /**
     * Pauses until eventName is reported (handle "event") or the deadline passes ("timeout").
     * Optional: correlationKey, timeoutAt (fixed timestamp), timeoutMs or timeoutMinutes.
     */
    NodeOutcome waitForEvent(Map<String, Object> configuration, GraphIndex graph, String nodeId, RunState state) {
        String event = asString(WorkflowValueResolver.resolve(configuration.get("eventName"), state.vars));
        if (event == null || event.isBlank()) {
            return NodeOutcome.fail("The wait step needs the name of the expected event");
        }
        String mapping = asString(WorkflowValueResolver.resolve(configuration.get("correlationKey"), state.vars));

        if (state.dryRun) {
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("success", true);
            result.put("simulated", true);
            result.put("eventName", event);
            state.vars.put(nodeId, result);
            state.addStep("waitForEventNode", nodeId, "simulated", "Dry run - not waiting for '" + event + "'");
            return NodeOutcome.withHandles("event");
        }

        Long workflowId = toLong(state.context.get("workflowId"));
        Integer version = toInt(state.context.get("workflowVersion"));
        if (workflowId == null || version == null) {
            return NodeOutcome.fail("The wait step is missing the flow context");
        }

        LocalDateTime deadline = null;
        String deadlineText = asString(WorkflowValueResolver.resolve(configuration.get("timeoutAt"), state.vars));
        if (deadlineText != null && !deadlineText.isBlank()) {
            try {
                deadline = LocalDateTime.parse(deadlineText.trim());
            } catch (Exception e) {
                return NodeOutcome.fail("The deadline '" + deadlineText + "' is not a valid point in time");
            }
        }
        Long millis = toLong(configuration.get("timeoutMs"));
        Long minutes = toLong(configuration.get("timeoutMinutes"));
        if (deadline == null && millis != null && millis > 0) {
            deadline = LocalDateTime.now().plusNanos(millis * 1_000_000L);
        } else if (deadline == null && minutes != null && minutes > 0) {
            deadline = LocalDateTime.now().plusMinutes(minutes);
        }

        var wait = services.eventWaitService.register(workflowId, version, nodeId, event, mapping,
                deadline, asString(state.context.get("username")),
                asString(state.context.get("tenantId")),
                json.suspensionContext(state), graph.nodes(), graph.edges());

        state.addStep("waitForEventNode", nodeId, "success",
                "Waiting for '" + event + "'"
                        + (mapping != null && !mapping.isBlank() ? " (" + mapping + ")" : "")
                        + (deadline != null ? " until " + deadline : " without a deadline"));

        Map<String, Object> info = new HashMap<>();
        info.put("waitId", wait.getWaitId());
        info.put("pauseReason", "event");
        info.put("eventName", event);
        return NodeOutcome.suspend(info);
    }

    NodeOutcome timer(Map<String, Object> configuration, String nodeId, RunState state) {
        TimerMode timerMode = TimerMode.fromString(String.valueOf(configuration.getOrDefault("timerMode", "delay")));
        if (timerMode == TimerMode.DELAY) {
            long delayMs = delayToMillis(configuration);
            if (delayMs <= 0) {
                return NodeOutcome.fail("Invalid timer delay configuration");
            }
            if (delayMs <= MAX_INLINE_DELAY_MS) {
                try {
                    Thread.sleep(delayMs);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return NodeOutcome.fail("Timer delay was interrupted");
                }
                state.vars.put(nodeId, Map.of("timerStatus", "complete", "delayMs", delayMs));
                state.vars.put("timerStatus", "complete");
                state.addStep("timerNode", nodeId, "success", "Delayed execution for " + delayMs + " ms");
                return NodeOutcome.ok();
            }
        }
        return scheduleTimerJob(configuration, nodeId, timerMode, state);
    }

    private NodeOutcome scheduleTimerJob(Map<String, Object> configuration, String nodeId,
                                         TimerMode timerMode, RunState state) {
        Long workflowId = toLong(state.context.get("workflowId"));
        Integer workflowVersion = toInt(state.context.get("workflowVersion"));
        if (workflowId == null || workflowVersion == null) {
            return NodeOutcome.fail("Missing workflow context for timer scheduling");
        }
        LocalDateTime scheduledTime = calculateScheduledTime(configuration);
        var job = services.jobQueueService.scheduleJob(
                workflowId, workflowVersion, nodeId,
                new HashMap<>(state.input), json.suspensionContext(state),
                scheduledTime, TimerMode.SCHEDULE, new HashMap<>(configuration),
                asString(state.context.getOrDefault("username", "system")));

        state.addStep("timerNode", nodeId, "success", "Workflow paused - scheduled for "
                + scheduledTime.format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
        Map<String, Object> info = new HashMap<>();
        info.put("jobId", job.getJobId());
        info.put("scheduledTime", scheduledTime.toString());
        info.put("pauseReason", "timer");
        info.put("timerMode", timerMode.toString());
        return NodeOutcome.suspend(info);
    }

    NodeOutcome approval(Map<String, Object> configuration, String nodeId, RunState state) {
        Long workflowId = toLong(state.context.get("workflowId"));
        Integer workflowVersion = toInt(state.context.get("workflowVersion"));
        String tenantId = asString(state.context.getOrDefault("tenantId", "default"));
        String username = asString(state.context.getOrDefault("username", "system"));
        if (workflowId == null || workflowVersion == null) {
            return NodeOutcome.fail("Missing workflow context for approval node");
        }
        var approval = services.approvalService.createApprovalRequest(
                workflowId, workflowVersion, nodeId, tenantId, username,
                configuration, json.suspensionContext(state), new HashMap<>(state.input));

        state.addStep("approvalNode", nodeId, "success",
                "Workflow paused - waiting for approval " + approval.getApprovalId());
        Map<String, Object> info = new HashMap<>();
        info.put("approvalId", approval.getApprovalId());
        info.put("pauseReason", "approval");
        info.put("approvalStatus", "pending");
        return NodeOutcome.suspend(info);
    }

    private static LocalDateTime calculateScheduledTime(Map<String, Object> configuration) {
        String scheduleType = String.valueOf(configuration.getOrDefault("scheduleType", "delay")).toLowerCase();
        LocalDateTime now = LocalDateTime.now();
        if ("specific_time".equals(scheduleType)) {
            String specificTime = asString(configuration.get("specificTime"));
            if (specificTime != null) {
                try {
                    return LocalDateTime.parse(specificTime, DateTimeFormatter.ISO_LOCAL_DATE_TIME);
                } catch (Exception e) {
                    logger.warn("Invalid specific time format: {}", specificTime);
                }
            }
        } else if ("daily".equals(scheduleType)) {
            String dailyTime = String.valueOf(configuration.getOrDefault("dailyTime", "14:00"));
            try {
                String[] parts = dailyTime.split(":");
                LocalDateTime scheduled = now.withHour(Integer.parseInt(parts[0]))
                        .withMinute(parts.length > 1 ? Integer.parseInt(parts[1]) : 0)
                        .withSecond(0).withNano(0);
                return scheduled.isBefore(now) ? scheduled.plusDays(1) : scheduled;
            } catch (Exception e) {
                logger.warn("Invalid daily time format: {}", dailyTime);
            }
        }
        return now.plusSeconds(Math.max(1, delayToMillis(configuration) / 1000));
    }

    private static long delayToMillis(Map<String, Object> configuration) {
        int amount = toInt(configuration.getOrDefault("delayAmount", 1));
        String unit = String.valueOf(configuration.getOrDefault("delayUnit", "minutes")).toLowerCase();
        if (amount <= 0) {
            return 0;
        }
        return switch (unit) {
            case "seconds" -> amount * 1000L;
            case "hours" -> amount * 3_600_000L;
            case "days" -> amount * 86_400_000L;
            default -> amount * 60_000L;
        };
    }
}
