package ai.octryx.capisco.workflow.notification;

/**
 * A resolved recipient; channels use email, phone or username as they need.
 * The tenant is the user's assignment and null for a literal address, which in-app therefore skips.
 */
public record NotificationRecipient(String username, String email, String phone, Long tenantId) {

    public static NotificationRecipient ofEmail(String email) {
        return new NotificationRecipient(null, email, null, null);
    }

    public static NotificationRecipient ofUser(String username, String email, Long tenantId) {
        return new NotificationRecipient(username, email, null, tenantId);
    }

    public static NotificationRecipient ofPhone(String phone) {
        return new NotificationRecipient(null, null, phone, null);
    }
}
