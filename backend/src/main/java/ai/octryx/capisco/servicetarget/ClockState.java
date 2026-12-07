package ai.octryx.capisco.servicetarget;

/** Whether a target's time runs, is paused (waiting for someone outside the team, say) or the target is met. */
public enum ClockState {
    RUNNING,
    PAUSED,
    MET
}
