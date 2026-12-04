package ai.octryx.capisco.workflow.notification;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import ai.octryx.capisco.connector.OutboundHttp;
import ai.octryx.capisco.moduleapi.connector.ConnectorResponse;

import java.time.Duration;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Posts the event as JSON to webhookUrl from the node (else the default URL), with optional webhookHeaders.
 * The call goes through the egress-guarded client, so the installation policy decides which hosts are reachable.
 */
@Component
public class WebhookNotificationChannel implements NotificationChannel {

    private static final Logger logger = LoggerFactory.getLogger(WebhookNotificationChannel.class);

    private final NotificationProperties properties;
    private final ObjectMapper objectMapper;
    private final OutboundHttp outbound;

    public WebhookNotificationChannel(NotificationProperties properties, ObjectMapper objectMapper, OutboundHttp outbound) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.outbound = outbound;
    }

    @Override
    public boolean supports(EventType eventType) {
        return eventType == EventType.WEBHOOK;
    }

    @Override
    @SuppressWarnings("unchecked")
    public void send(WorkflowEvent event, List<NotificationRecipient> recipients) throws Exception {
        if (!properties.getWebhook().isEnabled()) {
            throw new IllegalStateException("Webhook notifications are disabled (app.notifications.webhook.enabled=false)");
        }

        Map<String, Object> configuration = readConfiguration(event);
        String url = configuration.get("webhookUrl") != null ? String.valueOf(configuration.get("webhookUrl")) : null;
        if (url == null || url.isBlank()) {
            url = properties.getWebhook().getDefaultUrl();
        }
        if (url == null || url.isBlank()) {
            throw new IllegalStateException("No webhook URL configured for event " + event.getEventId());
        }

        Map<String, Object> payload = new HashMap<>();
        payload.put("eventId", event.getEventId());
        payload.put("eventType", event.getEventType().toString());
        payload.put("workflowId", event.getWorkflowId());
        payload.put("workflowVersion", event.getWorkflowVersion());
        payload.put("nodeId", event.getNodeId());
        payload.put("tenantId", event.getTenantId());
        payload.put("triggeredBy", event.getTriggeredBy());
        payload.put("triggeredAt", event.getTriggeredAt() != null ? event.getTriggeredAt().toString() : null);
        payload.put("priority", event.getPriority().toString());
        payload.put("title", event.getTitle());
        payload.put("message", event.getMessage());
        if (event.getContextData() != null && !event.getContextData().isBlank()) {
            try {
                payload.put("context", objectMapper.readValue(event.getContextData(), Map.class));
            } catch (Exception ignored) {
                payload.put("context", event.getContextData());
            }
        }

        Map<String, String> headers = new LinkedHashMap<>();
        Object configured = configuration.get("webhookHeaders");
        if (configured instanceof Map) {
            ((Map<String, Object>) configured).forEach((k, v) -> headers.put(k, String.valueOf(v)));
        }
        headers.put("Content-Type", "application/json");

        ConnectorResponse response = outbound.send("POST", url, headers, objectMapper.writeValueAsBytes(payload),
                Duration.ofSeconds(properties.getWebhook().getTimeoutSeconds()));
        if (!OutboundHttp.ok(response)) {
            throw new IllegalStateException("Webhook answered with status " + response.status());
        }
        logger.info("Webhook notification {} delivered to {}", event.getEventId(), url);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> readConfiguration(WorkflowEvent event) {
        try {
            if (event.getMetadata() != null) {
                Map<String, Object> metadata = objectMapper.readValue(event.getMetadata(), Map.class);
                if (metadata.get("originalConfiguration") instanceof Map) {
                    return (Map<String, Object>) metadata.get("originalConfiguration");
                }
            }
        } catch (Exception e) {
            logger.debug("Could not read event configuration: {}", e.getMessage());
        }
        return Map.of();
    }
}
