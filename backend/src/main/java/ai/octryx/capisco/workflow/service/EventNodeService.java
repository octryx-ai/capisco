package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.notification.NotificationCategory;
import ai.octryx.capisco.notification.NotificationLink;
import ai.octryx.capisco.notification.NotificationPublisher;
import ai.octryx.capisco.notification.NotificationRequest;
import ai.octryx.capisco.notification.NotificationSeverity;
import ai.octryx.capisco.notification.NotificationTarget;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import ai.octryx.capisco.workflow.notification.NotificationRecipient;
import ai.octryx.capisco.workflow.notification.NotificationRecipientResolver;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Runs event nodes: resolves title and link, stores the event and publishes in-app notifications right away.
 */
@Service
public class EventNodeService {

    private static final Logger logger = LoggerFactory.getLogger(EventNodeService.class);

    /** Source of a notification, for the reader and for grouping. */
    private static final String SOURCE_WORKFLOW = "WORKFLOW";

    private static final Pattern PLACEHOLDER = Pattern.compile("\\$\\{([^}]+)\\}");

    private final EventService eventService;
    private final NotificationRecipientResolver recipientResolver;
    private final NotificationPublisher notificationPublisher;

    @Autowired
    public EventNodeService(EventService eventService,
                            NotificationRecipientResolver recipientResolver,
                            NotificationPublisher notificationPublisher) {
        this.eventService = eventService;
        this.recipientResolver = recipientResolver;
        this.notificationPublisher = notificationPublisher;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> handleEventNode(Map<String, Object> nodeConfig, Map<String, Object> contextVariables) {
        try {
            Map<String, Object> configuration = (Map<String, Object>) nodeConfig.get("configuration");
            if (configuration == null) {
                return createErrorResult("Event node configuration is missing");
            }

            Long workflowId = (Long) contextVariables.get("workflowId");
            Integer workflowVersion = (Integer) contextVariables.get("workflowVersion");
            String nodeId = (String) contextVariables.get("currentNodeId");
            String tenantId = (String) contextVariables.get("tenantId");
            String username = (String) contextVariables.get("username");
            
            if (workflowId == null || workflowVersion == null || nodeId == null || 
                tenantId == null || username == null) {
                return createErrorResult("Missing required workflow context for event");
            }

            String title = (String) configuration.get("title");
            String message = (String) configuration.get("message");
            if (title == null || title.trim().isEmpty()) {
                return createErrorResult("Event title is required");
            }
            if (message == null || message.trim().isEmpty()) {
                return createErrorResult("Event message is required");
            }

            // An unresolved title is what the bell shows in bold, so a missing value is an error.
            String unresolvedInTitle = firstUnresolvedPlaceholder(title, contextVariables);
            if (unresolvedInTitle != null) {
                return createErrorResult("The event title uses ${" + unresolvedInTitle
                        + "}, and the run has no such value");
            }
            title = WorkflowValueResolver.interpolate(title, contextVariables);
            if (title.trim().isEmpty()) {
                return createErrorResult("Event title is empty once its placeholders are resolved");
            }

            // The link is checked after resolution and before anything is written: the stored string must be safe.
            boolean inApp = isInApp(configuration);
            String linkTemplate = (String) configuration.get("link");
            String unresolvedInLink = firstUnresolvedPlaceholder(linkTemplate, contextVariables);
            if (inApp && unresolvedInLink != null) {
                return createErrorResult("The notification link uses ${" + unresolvedInLink
                        + "}, and the run has no such value");
            }
            String link = WorkflowValueResolver.interpolate(linkTemplate, contextVariables);
            if (inApp && !NotificationLink.isValid(link)) {
                return createErrorResult("An in-app notification needs a link inside the application:"
                        + " one leading '/', no scheme and no protocol-relative form. Refused: " + link);
            }

            logger.info("Creating event '{}' for workflow {} node {} by user {}",
                       title, workflowId, nodeId, username);

            // Downstream reads the resolved values, so bell and email cannot disagree about the title.
            Map<String, Object> resolvedConfiguration = new HashMap<>(configuration);
            resolvedConfiguration.put("title", title);
            if (link != null) {
                resolvedConfiguration.put("link", link);
            }

            var event = eventService.createEvent(
                workflowId,
                workflowVersion,
                nodeId,
                tenantId,
                username,
                resolvedConfiguration,
                contextVariables
            );

            // In-app recipients are resolved now: later delivery runs on a timer thread without a session.
            if (event.getEventType() == EventType.IN_APP) {
                try {
                    int recipientCount = publishInApp(event, resolvedConfiguration, contextVariables, link);
                    Map<String, Object> result = successResult(event);
                    result.put("recipientCount", recipientCount);
                    logger.info("Event {} created successfully with status {} for {} recipient(s)",
                            event.getEventId(), event.getStatus(), recipientCount);
                    return result;
                } catch (IllegalArgumentException reachesNobody) {
                    // A step that quietly notifies nobody is worse than none, so this is an error.
                    logger.warn("Event {} was created but reaches nobody: {}",
                            event.getEventId(), reachesNobody.getMessage());
                    Map<String, Object> failed = createErrorResult(reachesNobody.getMessage());
                    failed.put("eventId", event.getEventId());
                    failed.put("recipientCount", 0);
                    return failed;
                }
            }

            logger.info("Event {} created successfully with status {}",
                       event.getEventId(), event.getStatus());

            return successResult(event);

        } catch (Exception e) {
            logger.error("Error executing event node: {}", e.getMessage(), e);
            return createErrorResult("Event node error: " + e.getMessage());
        }
    }

    /** The variables an event step leaves behind for the steps after it. */
    private Map<String, Object> successResult(WorkflowEvent event) {
        Map<String, Object> result = new HashMap<>();
        result.put("success", true);
        result.put("eventId", event.getEventId());
        result.put("eventType", event.getEventType().toString());
        result.put("eventScope", event.getScope().toString());
        result.put("eventPriority", event.getPriority().toString());
        result.put("eventStatus", event.getStatus().toString());
        result.put("title", event.getTitle());
        result.put("triggeredAt", event.getTriggeredAt().toString());

        result.put("eventTriggered", true);
        result.put("lastEventId", event.getEventId());
        result.put("message", "Event triggered successfully: " + event.getTitle());
        return result;
    }

    /**
     * Writes one notification row per recipient, scoped by the tenant snapshot of the run context.
     * Throws IllegalArgumentException when nobody, or more than the fan-out limit, would be reached.
     */
    private int publishInApp(WorkflowEvent event, Map<String, Object> configuration,
                             Map<String, Object> contextVariables, String link) {
        TenantScopeSnapshot scope = TenantScopeSnapshot.fromContext(contextVariables);
        List<NotificationRecipient> recipients = recipientResolver.resolve(event, scope);
        List<NotificationTarget> targets = recipients.stream()
                .filter(recipient -> recipient.username() != null)
                .map(recipient -> new NotificationTarget(recipient.username(), recipient.tenantId()))
                .toList();

        NotificationRequest request = new NotificationRequest(
                category(configuration),
                NotificationSeverity.of(event.getPriority()),
                event.getTitle(),
                event.getMessage(),
                link,
                SOURCE_WORKFLOW,
                event.getEventId());
        return notificationPublisher.publish(request, targets);
    }

    /** The configured category, or TASK: a workflow step addressed to a person usually is one. */
    private static NotificationCategory category(Map<String, Object> configuration) {
        Object configured = configuration.get("category");
        if (configured == null || configured.toString().isBlank()) {
            return NotificationCategory.TASK;
        }
        try {
            return NotificationCategory.valueOf(configured.toString().trim().toUpperCase());
        } catch (IllegalArgumentException unknown) {
            return NotificationCategory.TASK;
        }
    }

    /** What the type will be once EventService has applied its own default. */
    private static boolean isInApp(Map<String, Object> configuration) {
        Object type = configuration.get("eventType");
        if (type == null || type.toString().isBlank()) {
            return true;
        }
        return EventType.IN_APP.name().equalsIgnoreCase(type.toString().trim());
    }

    /**
     * The first placeholder the run cannot fill, or null. Interpolation would silently drop it, which is wrong
     * for titles and links that must be exact.
     */
    private String firstUnresolvedPlaceholder(String template, Map<String, Object> variables) {
        if (template == null || template.isBlank()) {
            return null;
        }
        Matcher m = PLACEHOLDER.matcher(template);
        while (m.find()) {
            String path = m.group(1);
            if (WorkflowValueResolver.value(variables, path) == null) {
                return path;
            }
        }
        return null;
    }

    private Map<String, Object> createErrorResult(String errorMessage) {
        Map<String, Object> result = new HashMap<>();
        result.put("success", false);
        result.put("error", errorMessage);
        result.put("eventTriggered", false);
        return result;
    }
}