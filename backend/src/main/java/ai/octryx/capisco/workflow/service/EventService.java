package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.instance.TaskLease;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.workflow.model.EventPriority;
import ai.octryx.capisco.workflow.model.EventScope;
import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import ai.octryx.capisco.workflow.notification.NotificationChannel;
import ai.octryx.capisco.workflow.notification.NotificationProperties;
import ai.octryx.capisco.workflow.notification.NotificationRecipientResolver;
import ai.octryx.capisco.workflow.repository.WorkflowEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Workflow events (notifications): creation from event nodes and delivery through the notification channels.
 */
@Service
public class EventService {

    private static final Logger logger = LoggerFactory.getLogger(EventService.class);

    private final WorkflowEventRepository eventRepository;
    private final ObjectMapper objectMapper;
    private final List<NotificationChannel> channels;
    private final NotificationRecipientResolver recipientResolver;
    private final NotificationProperties notificationProperties;

    @Autowired(required = false)
    private InstanceRole instanceRole;

    @Autowired(required = false)
    private TaskLease taskLease;

    @Autowired
    public EventService(WorkflowEventRepository eventRepository,
                        ObjectMapper objectMapper,
                        List<NotificationChannel> channels,
                        NotificationRecipientResolver recipientResolver,
                        NotificationProperties notificationProperties) {
        this.eventRepository = eventRepository;
        this.objectMapper = objectMapper;
        this.channels = channels;
        this.recipientResolver = recipientResolver;
        this.notificationProperties = notificationProperties;
    }

    /**
     * Runs in its own transaction so the notification survives a failing caller transaction.
     * High-priority events are delivered immediately, the rest by the scheduled sweep.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public WorkflowEvent createEvent(
            Long workflowId,
            Integer workflowVersion,
            String nodeId,
            String tenantId,
            String triggeredBy,
            Map<String, Object> configuration,
            Map<String, Object> contextData) {
        try {
            String eventId = UUID.randomUUID().toString();
            // The default is what an unopened node does, so it must be a type that works: in-app.
            String typeStr = (String) configuration.getOrDefault("eventType", "IN_APP");
            EventType eventType = EventType.valueOf(typeStr.toUpperCase());

            WorkflowEvent event = new WorkflowEvent(
                    eventId, workflowId, workflowVersion, nodeId, tenantId, triggeredBy, eventType);

            // No fallback title: a generic title arriving repeatedly gets the bell muted.
            String title = (String) configuration.get("title");
            if (title == null || title.isBlank()) {
                throw new IllegalArgumentException("Event title is required");
            }
            event.setTitle(title);
            event.setMessage(EventTargets.resolveMessageTemplate((String) configuration.get("message"), contextData));

            String scopeStr = (String) configuration.getOrDefault("scope", "USER");
            event.setScope(EventScope.valueOf(scopeStr.toUpperCase()));
            EventTargets.resolve(event, configuration, contextData, objectMapper);

            String priorityStr = (String) configuration.getOrDefault("priority", "NORMAL");
            event.setPriority(EventPriority.valueOf(priorityStr.toUpperCase()));
            event.setContextData(objectMapper.writeValueAsString(contextData));

            // The addressable tenants are frozen onto the row: delivery runs later without a session.
            Map<String, Object> metadata = new HashMap<>();
            metadata.put("originalConfiguration", configuration);
            metadata.putAll(TenantScopeSnapshot.fromContext(contextData).asContextEntries());
            event.setMetadata(objectMapper.writeValueAsString(metadata));

            WorkflowEvent saved = eventRepository.save(event);
            logger.info("Created event {} of type {} for workflow {} by user {}",
                    eventId, eventType, workflowId, triggeredBy);

            if (event.isHighPriority()) {
                processEvent(saved);
            }
            return saved;
        } catch (Exception e) {
            logger.error("Failed to create event for workflow {} node {}: {}",
                    workflowId, nodeId, e.getMessage(), e);
            throw new RuntimeException("Failed to create event", e);
        }
    }

    /** Dispatches the event to its channel; failed deliveries stay pending until the retry limit. */
    @Transactional
    public boolean processEvent(WorkflowEvent event) {
        logger.info("Processing event {} of type {}", event.getEventId(), event.getEventType());

        var channel = channels.stream()
                .filter(c -> c.supports(event.getEventType()))
                .findFirst()
                .orElse(null);
        if (channel == null) {
            logger.warn("Unsupported event type: {}", event.getEventType());
            event.markAsFailed("Unsupported event type: " + event.getEventType());
            eventRepository.save(event);
            return false;
        }

        try {
            var recipients = recipientResolver.resolve(event, addressableTenants(event));
            channel.send(event, recipients);
            event.markAsSent();
            eventRepository.save(event);
            return true;
        } catch (Exception e) {
            return handleDeliveryFailure(event, e);
        }
    }

    /** The tenants stored on the row; an event without a readable snapshot addresses nobody. */
    private TenantScopeSnapshot addressableTenants(WorkflowEvent event) {
        if (event.getMetadata() == null || event.getMetadata().isBlank()) {
            return TenantScopeSnapshot.nobody();
        }
        try {
            Map<String, Object> metadata = objectMapper.readValue(event.getMetadata(),
                    new TypeReference<Map<String, Object>>() {});
            return TenantScopeSnapshot.fromContext(metadata);
        } catch (Exception e) {
            logger.warn("Event {} carries unreadable metadata - it addresses nobody: {}",
                    event.getEventId(), e.getMessage());
            return TenantScopeSnapshot.nobody();
        }
    }

    private boolean handleDeliveryFailure(WorkflowEvent event, Exception error) {
        int attempts = event.getRetryCount() + 1;
        event.setRetryCount(attempts);
        if (attempts >= notificationProperties.getMaxRetries()) {
            logger.error("Event {} failed permanently after {} attempts: {}",
                    event.getEventId(), attempts, error.getMessage());
            event.markAsFailed(error.getMessage());
        } else {
            logger.warn("Event {} delivery attempt {} failed, will retry: {}",
                    event.getEventId(), attempts, error.getMessage());
            event.setErrorMessage(error.getMessage());
        }
        eventRepository.save(event);
        return false;
    }

    @Scheduled(fixedRate = 30000)
    @Transactional
    public void processPendingEvents() {
        once("EventService.processPendingEvents", 30L, this::processPendingEventsNow);
    }

    /** Called only by the instance holding the lease. */
    void processPendingEventsNow() {
        try {
            List<WorkflowEvent> pendingEvents = eventRepository.findPendingEvents();
            logger.debug("Processing {} pending events", pendingEvents.size());
            for (WorkflowEvent event : pendingEvents) {
                processEvent(event);
            }
        } catch (Exception e) {
            logger.error("Error in scheduled event processing: {}", e.getMessage(), e);
        }
    }

    private void once(String task, long everySeconds, Runnable work) {
        ScheduledOnce.run(instanceRole, taskLease, task, everySeconds, work);
    }
}
