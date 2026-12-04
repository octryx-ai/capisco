package ai.octryx.capisco.notification;

/** One resolved recipient: an existing person and their assigned tenant; without a tenant there is no target. */
public record NotificationTarget(String username, Long tenantId) {
}
