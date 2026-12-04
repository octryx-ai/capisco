package ai.octryx.capisco.user;

// DTO for toggling user status
public class ToggleStatusRequest {
    private boolean isActive;

    // Getter and Setter
    public boolean isActive() { return isActive; }
    public void setActive(boolean active) { isActive = active; }
}
