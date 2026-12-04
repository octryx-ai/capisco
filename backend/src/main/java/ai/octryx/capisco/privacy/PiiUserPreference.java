package ai.octryx.capisco.privacy;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/** A user's own choice of the masking switch, kept on the server so it follows the user to every browser. */
@Entity
@Table(name = "pii_user_preference")
public class PiiUserPreference {

    @Id
    @Column(name = "username", length = 100)
    private String username;

    @Column(name = "masked", nullable = false)
    private boolean masked;

    @Column(name = "changed_at")
    private LocalDateTime changedAt;

    public PiiUserPreference() {
    }

    public PiiUserPreference(String username, boolean masked) {
        this.username = username;
        this.masked = masked;
        this.changedAt = LocalDateTime.now();
    }

    public String getUsername() { return username; }
    public boolean isMasked() { return masked; }
    public void setMasked(boolean masked) { this.masked = masked; this.changedAt = LocalDateTime.now(); }
    public LocalDateTime getChangedAt() { return changedAt; }
}
