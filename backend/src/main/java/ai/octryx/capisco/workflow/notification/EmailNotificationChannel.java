package ai.octryx.capisco.workflow.notification;

import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Sends workflow event notifications as emails via the configured Spring mail sender
 * (spring.mail.*). Enabled with app.notifications.email.enabled=true.
 */
@Component
public class EmailNotificationChannel implements NotificationChannel {

    private static final Logger logger = LoggerFactory.getLogger(EmailNotificationChannel.class);

    private final NotificationProperties properties;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    public EmailNotificationChannel(NotificationProperties properties,
                                    ObjectProvider<JavaMailSender> mailSenderProvider) {
        this.properties = properties;
        this.mailSenderProvider = mailSenderProvider;
    }

    @Override
    public boolean supports(EventType eventType) {
        return eventType == EventType.EMAIL;
    }

    @Override
    public void send(WorkflowEvent event, List<NotificationRecipient> recipients) throws Exception {
        if (!properties.getEmail().isEnabled()) {
            throw new IllegalStateException("Email notifications are disabled (app.notifications.email.enabled=false)");
        }
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            throw new IllegalStateException("No mail sender configured (spring.mail.* is missing)");
        }
        String[] to = recipients.stream()
                .map(NotificationRecipient::email)
                .filter(email -> email != null && !email.isBlank())
                .distinct()
                .toArray(String[]::new);
        if (to.length == 0) {
            throw new IllegalStateException("No email recipients could be resolved for event " + event.getEventId());
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(properties.getEmail().getFrom());
        message.setTo(to);
        message.setSubject(properties.getEmail().getSubjectPrefix() + event.getTitle());
        message.setText(event.getMessage() != null ? event.getMessage() : event.getTitle());
        mailSender.send(message);

        logger.info("Email notification {} sent to {} recipient(s)", event.getEventId(), to.length);
    }
}
