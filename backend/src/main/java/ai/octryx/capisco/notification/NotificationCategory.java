package ai.octryx.capisco.notification;

/** What kind of thing a notification is about: a closed set that picks the icon and may be shown outside the app. */
public enum NotificationCategory {

    /** Something is waiting for a decision. */
    APPROVAL,

    /** Something is waiting to be done. */
    TASK,

    /** Something finished and the outcome is worth looking at. */
    RESULT,

    /** The platform itself has something to say. */
    SYSTEM
}
