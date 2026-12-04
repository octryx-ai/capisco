package ai.octryx.capisco.notification;

import java.time.LocalDateTime;

/** What a notification looks like on the wire, so the entity (whose event holds the run context) is never returned. */
public record NotificationDto(
        Long id,
        NotificationCategory category,
        NotificationSeverity severity,
        String title,
        String text,
        String link,
        LocalDateTime createdAt,
        LocalDateTime readAt,
        String sourceType,
        String sourceId,
        String titleKey,
        String textKey,
        java.util.Map<String, String> params) {

    private static final com.fasterxml.jackson.databind.ObjectMapper JSON = new com.fasterxml.jackson.databind.ObjectMapper();

    /** The placeholder values of a platform notification; empty for an unreadable or absent value. */
    static java.util.Map<String, String> params(String json) {
        if (json == null || json.isBlank()) {
            return java.util.Map.of();
        }
        try {
            var node = JSON.readTree(json);
            var out = new java.util.LinkedHashMap<String, String>();
            node.fields().forEachRemaining(e -> {
                if (e.getValue().isValueNode()) out.put(e.getKey(), e.getValue().asText());
            });
            return out;
        } catch (Exception e) {
            return java.util.Map.of();
        }
    }

    public static NotificationDto of(Notification notification) {
        return new NotificationDto(
                notification.getId(),
                notification.getCategory(),
                notification.getSeverity(),
                notification.getTitle(),
                notification.getText(),
                notification.getLink(),
                notification.getCreatedAt(),
                notification.getReadAt(),
                notification.getSourceType(),
                notification.getSourceId(),
                notification.getTitleKey(),
                notification.getTextKey(),
                params(notification.getTextParams()));
    }
}
