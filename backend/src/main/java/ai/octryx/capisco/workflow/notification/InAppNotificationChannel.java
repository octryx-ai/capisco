package ai.octryx.capisco.workflow.notification;

import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.List;

/** In-app notifications live in workflow_events and are served via /api/workflow/events; delivery only marks them sent. */
@Component
public class InAppNotificationChannel implements NotificationChannel {

    private static final Logger logger = LoggerFactory.getLogger(InAppNotificationChannel.class);

    @Override
    public boolean supports(EventType eventType) {
        return eventType == EventType.IN_APP;
    }

    @Override
    public void send(WorkflowEvent event, List<NotificationRecipient> recipients) {
        logger.info("In-app notification {} stored for tenant {} ({} resolved recipient(s))",
                event.getEventId(), event.getTenantId(), recipients.size());
    }
}
