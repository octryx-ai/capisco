package ai.octryx.capisco.notification;

import ai.octryx.capisco.workflow.model.EventPriority;

/** How loudly a notification asks to be looked at; three steps, since "low" and "normal" mean the same to a reader. */
public enum NotificationSeverity {

    /** Worth knowing. Does not colour the bell. */
    INFO,

    /** Worth looking at today. */
    WARNING,

    /** Worth interrupting for. */
    CRITICAL;

    /**
     * The severity behind an event priority, so that configurations written
     * before there was a severity keep meaning what they meant.
     */
    public static NotificationSeverity of(EventPriority priority) {
        if (priority == null) {
            return INFO;
        }
        return switch (priority) {
            case LOW, NORMAL -> INFO;
            case HIGH -> WARNING;
            case URGENT -> CRITICAL;
        };
    }
}
