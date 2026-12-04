package ai.octryx.capisco.workflow.model;

/** Timer node mode: an inline delay or a scheduled job. */
public enum TimerMode {
    DELAY,
    SCHEDULE;

    /** Case-insensitive parse; unknown or null values fall back to DELAY. */
    public static TimerMode fromString(String value) {
        if (value == null) {
            return DELAY;
        }
        try {
            return TimerMode.valueOf(value.toUpperCase());
        } catch (IllegalArgumentException e) {
            return DELAY;
        }
    }
}
