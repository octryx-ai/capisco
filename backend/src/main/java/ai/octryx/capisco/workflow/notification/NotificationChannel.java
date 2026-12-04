package ai.octryx.capisco.workflow.notification;

import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;

import java.util.List;

/** A delivery channel for workflow events (email, Slack, webhook, SMS, in-app). */
public interface NotificationChannel {

    boolean supports(EventType eventType);

    /** Delivers the event; a thrown exception lets the caller handle retries and status. */
    void send(WorkflowEvent event, List<NotificationRecipient> recipients) throws Exception;
}
