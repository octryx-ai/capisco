package ai.octryx.capisco.servicetarget;

/** What a met target does when its object is reopened: stays met, counts on from where it stopped, or starts again. */
public enum ReopenRule {
    KEEP,
    CONTINUE,
    RESTART
}
