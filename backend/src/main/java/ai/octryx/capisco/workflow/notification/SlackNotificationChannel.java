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
import java.util.List;
import java.util.Map;

/**
 * Posts to a Slack incoming webhook: slackWebhookUrl from the node, else app.notifications.slack.webhook-url.
 * The call goes through the egress-guarded client.
 */
@Component
public class SlackNotificationChannel implements NotificationChannel {

    private static final Logger logger = LoggerFactory.getLogger(SlackNotificationChannel.class);

    private final NotificationProperties properties;
    private final ObjectMapper objectMapper;
    private final OutboundHttp outbound;

    public SlackNotificationChannel(NotificationProperties properties, ObjectMapper objectMapper, OutboundHttp outbound) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.outbound = outbound;
    }

    @Override
    public boolean supports(EventType eventType) {
        return eventType == EventType.SLACK;
    }

    @Override
    public void send(WorkflowEvent event, List<NotificationRecipient> recipients) throws Exception {
        if (!properties.getSlack().isEnabled()) {
            throw new IllegalStateException("Slack notifications are disabled (app.notifications.slack.enabled=false)");
        }
        String webhookUrl = extractConfiguredUrl(event, "slackWebhookUrl");
        if (webhookUrl == null || webhookUrl.isBlank()) {
            webhookUrl = properties.getSlack().getWebhookUrl();
        }
        if (webhookUrl == null || webhookUrl.isBlank()) {
            throw new IllegalStateException("No Slack webhook URL configured for event " + event.getEventId());
        }

        String text = "*" + event.getTitle() + "*"
                + (event.getMessage() != null && !event.getMessage().isBlank() ? "\n" + event.getMessage() : "");
        byte[] payload = objectMapper.writeValueAsBytes(Map.of("text", text));

        ConnectorResponse response = outbound.send("POST", webhookUrl, Map.of("Content-Type", "application/json"),
                payload, Duration.ofSeconds(10));
        if (!OutboundHttp.ok(response)) {
            throw new IllegalStateException("Slack webhook answered with status " + response.status());
        }
        logger.info("Slack notification {} sent", event.getEventId());
    }

    /** Reads a value from the original event node configuration stored in the event metadata. */
    @SuppressWarnings("unchecked")
    String extractConfiguredUrl(WorkflowEvent event, String key) {
        try {
            if (event.getMetadata() == null) {
                return null;
            }
            Map<String, Object> metadata = objectMapper.readValue(event.getMetadata(), Map.class);
            Object config = metadata.get("originalConfiguration");
            if (config instanceof Map) {
                Object value = ((Map<String, Object>) config).get(key);
                return value != null ? String.valueOf(value) : null;
            }
        } catch (Exception e) {
            logger.debug("Could not read '{}' from event metadata: {}", key, e.getMessage());
        }
        return null;
    }
}
