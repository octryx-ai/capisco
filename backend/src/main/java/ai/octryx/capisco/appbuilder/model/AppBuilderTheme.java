package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;

import java.time.LocalDateTime;

/**
 * Design theme for AppBuilder pages: a named collection of tokens (colours,
 * font, radius) as JSON. Exactly one theme can be active and is applied as CSS
 * variables in the editor and the viewer.
 */
@Entity
@Table(name = "appbuilder_themes")
public class AppBuilderTheme {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Column(nullable = false, unique = true, length = 100)
    private String name;

    /** JSON object with tokens, e.g. {"primaryColor":"#2563eb","pageBackground":"#f9fafb",...}. */
    @Column(columnDefinition = "TEXT")
    private String tokens;

    @Column(nullable = false)
    private boolean active = false;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getTokens() { return tokens; }
    public void setTokens(String tokens) { this.tokens = tokens; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
