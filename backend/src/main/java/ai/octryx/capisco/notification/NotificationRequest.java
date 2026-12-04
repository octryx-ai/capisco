package ai.octryx.capisco.notification;

/** What is to be said, once, however many it reaches; title and text are content shown as typed, never via i18n. */
public record NotificationRequest(
        NotificationCategory category,
        NotificationSeverity severity,
        String title,
        String text,
        String link,
        String sourceType,
        String sourceId) {
}
