package ai.octryx.capisco.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// DTO for resetting password
public class ResetPasswordRequest {
    @NotBlank
    @Size(min = 6, max = 40)
    private String password;

    // Getter and Setter
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
}
