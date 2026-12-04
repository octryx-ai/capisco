package ai.octryx.capisco.workflow.notification;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

/** Configuration of the notification channels (app.notifications.*). */
@Component
@ConfigurationProperties(prefix = "app.notifications")
public class NotificationProperties {

    private final Email email = new Email();
    private final Slack slack = new Slack();
    private final Webhook webhook = new Webhook();
    private final Sms sms = new Sms();

    /** Maximum delivery attempts before an event is marked as failed. */
    private int maxRetries = 3;

    public Email getEmail() {
        return email;
    }

    public Slack getSlack() {
        return slack;
    }

    public Webhook getWebhook() {
        return webhook;
    }

    public Sms getSms() {
        return sms;
    }

    public int getMaxRetries() {
        return maxRetries;
    }

    public void setMaxRetries(int maxRetries) {
        this.maxRetries = maxRetries;
    }

    public static class Email {
        private boolean enabled = false;
        private String from = "noreply@capisco.local";
        private String subjectPrefix = "[Capisco] ";

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getFrom() {
            return from;
        }

        public void setFrom(String from) {
            this.from = from;
        }

        public String getSubjectPrefix() {
            return subjectPrefix;
        }

        public void setSubjectPrefix(String subjectPrefix) {
            this.subjectPrefix = subjectPrefix;
        }
    }

    public static class Slack {
        private boolean enabled = false;
        /** Default incoming-webhook URL used when the event node does not configure its own. */
        private String webhookUrl;

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getWebhookUrl() {
            return webhookUrl;
        }

        public void setWebhookUrl(String webhookUrl) {
            this.webhookUrl = webhookUrl;
        }
    }

    public static class Webhook {
        private boolean enabled = true;
        /** Default target URL used when the event node does not configure its own. */
        private String defaultUrl;
        private int timeoutSeconds = 10;

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getDefaultUrl() {
            return defaultUrl;
        }

        public void setDefaultUrl(String defaultUrl) {
            this.defaultUrl = defaultUrl;
        }

        public int getTimeoutSeconds() {
            return timeoutSeconds;
        }

        public void setTimeoutSeconds(int timeoutSeconds) {
            this.timeoutSeconds = timeoutSeconds;
        }
    }

    /** Generic HTTP SMS gateway; the body template may use {phone}, {message} and {title}. */
    public static class Sms {
        private boolean enabled = false;
        private String url;
        private String method = "POST";
        private Map<String, String> headers = new HashMap<>();
        private String bodyTemplate = "{\"to\":\"{phone}\",\"text\":\"{message}\"}";

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getUrl() {
            return url;
        }

        public void setUrl(String url) {
            this.url = url;
        }

        public String getMethod() {
            return method;
        }

        public void setMethod(String method) {
            this.method = method;
        }

        public Map<String, String> getHeaders() {
            return headers;
        }

        public void setHeaders(Map<String, String> headers) {
            this.headers = headers;
        }

        public String getBodyTemplate() {
            return bodyTemplate;
        }

        public void setBodyTemplate(String bodyTemplate) {
            this.bodyTemplate = bodyTemplate;
        }
    }
}
