package ai.octryx.capisco.workflow.notification;

import com.fasterxml.jackson.core.io.JsonStringEncoder;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import ai.octryx.capisco.connector.OutboundHttp;
import ai.octryx.capisco.moduleapi.connector.ConnectorResponse;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Sends SMS via the configured HTTP gateway to targetPhones from the node or recipients with a phone number.
 * The gateway is called through the egress-guarded client.
 */
@Component
public class SmsNotificationChannel implements NotificationChannel {

    private static final Logger logger = LoggerFactory.getLogger(SmsNotificationChannel.class);

    private final NotificationProperties properties;
    private final ObjectMapper objectMapper;
    private final OutboundHttp outbound;

    public SmsNotificationChannel(NotificationProperties properties, ObjectMapper objectMapper, OutboundHttp outbound) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.outbound = outbound;
    }

    @Override
    public boolean supports(EventType eventType) {
        return eventType == EventType.SMS;
    }

    @Override
    public void send(WorkflowEvent event, List<NotificationRecipient> recipients) throws Exception {
        NotificationProperties.Sms sms = properties.getSms();
        if (!sms.isEnabled()) {
            throw new IllegalStateException("SMS notifications are disabled (app.notifications.sms.enabled=false)");
        }
        if (sms.getUrl() == null || sms.getUrl().isBlank()) {
            throw new IllegalStateException("No SMS gateway URL configured (app.notifications.sms.url)");
        }

        List<String> phones = collectPhones(event, recipients);
        if (phones.isEmpty()) {
            throw new IllegalStateException("No phone numbers could be resolved for event " + event.getEventId());
        }

        String message = event.getMessage() != null ? event.getMessage() : event.getTitle();
        int sent = 0;
        List<String> errors = new ArrayList<>();
        for (String phone : phones) {
            try {
                sendSingle(sms, phone, event.getTitle(), message);
                sent++;
            } catch (Exception e) {
                errors.add(phone + ": " + e.getMessage());
            }
        }
        if (sent == 0) {
            throw new IllegalStateException("SMS delivery failed for all recipients: " + String.join("; ", errors));
        }
        if (!errors.isEmpty()) {
            logger.warn("SMS event {} partially delivered ({} ok, {} failed): {}",
                    event.getEventId(), sent, errors.size(), String.join("; ", errors));
        } else {
            logger.info("SMS notification {} sent to {} recipient(s)", event.getEventId(), sent);
        }
    }

    private void sendSingle(NotificationProperties.Sms sms, String phone, String title, String message) {
        String body = sms.getBodyTemplate()
                .replace("{phone}", escapeJson(phone))
                .replace("{title}", escapeJson(title != null ? title : ""))
                .replace("{message}", escapeJson(message != null ? message : ""));

        Map<String, String> headers = new LinkedHashMap<>(sms.getHeaders());
        headers.put("Content-Type", "application/json");
        boolean get = "GET".equalsIgnoreCase(sms.getMethod());
        ConnectorResponse response = outbound.send(sms.getMethod(), sms.getUrl(), headers,
                get ? null : body.getBytes(StandardCharsets.UTF_8), Duration.ofSeconds(15));
        if (!OutboundHttp.ok(response)) {
            throw new IllegalStateException("SMS gateway answered with status " + response.status());
        }
    }

    @SuppressWarnings("unchecked")
    private List<String> collectPhones(WorkflowEvent event, List<NotificationRecipient> recipients) {
        List<String> phones = new ArrayList<>();
        try {
            if (event.getMetadata() != null) {
                Map<String, Object> metadata = objectMapper.readValue(event.getMetadata(), Map.class);
                if (metadata.get("originalConfiguration") instanceof Map) {
                    Object targetPhones = ((Map<String, Object>) metadata.get("originalConfiguration")).get("targetPhones");
                    if (targetPhones instanceof List) {
                        ((List<Object>) targetPhones).forEach(p -> phones.add(String.valueOf(p)));
                    } else if (targetPhones instanceof String s && !s.isBlank()) {
                        for (String p : s.split(",")) {
                            phones.add(p.trim());
                        }
                    }
                }
            }
        } catch (Exception e) {
            logger.debug("Could not read targetPhones from event metadata: {}", e.getMessage());
        }
        for (NotificationRecipient recipient : recipients) {
            if (recipient.phone() != null && !recipient.phone().isBlank()) {
                phones.add(recipient.phone());
            }
        }
        return phones.stream().distinct().toList();
    }

    private static String escapeJson(String value) {
        return new String(JsonStringEncoder.getInstance().quoteAsString(value));
    }
}
