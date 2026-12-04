package ai.octryx.capisco.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request bodies of {@link AuthController}. */
final class AuthRequests {

    private AuthRequests() {
    }

    static class ChangePasswordRequest {
        private String currentPassword;
        private String newPassword;

        public String getCurrentPassword() { return currentPassword; }
        public void setCurrentPassword(String currentPassword) { this.currentPassword = currentPassword; }
        public String getNewPassword() { return newPassword; }
        public void setNewPassword(String newPassword) { this.newPassword = newPassword; }
    }

    static class LoginRequest {
        @NotBlank
        @Size(max = 50)
        private String username;

        @NotBlank
        private String password;

        public String getUsername() { return username; }
        public void setUsername(String username) { this.username = username; }

        public String getPassword() { return password; }
        public void setPassword(String password) { this.password = password; }
    }

    static class RegisterRequest {
        @NotBlank
        @Size(max = 50)
        private String username;

        @NotBlank
        @Email
        @Size(max = 120)
        private String email;

        /** Same minimum as a password the user chooses (OwnPasswordService.MIN_LENGTH). */
        @NotBlank
        @Size(min = ai.octryx.capisco.user.OwnPasswordService.MIN_LENGTH, max = 128)
        private String password;

        public String getUsername() { return username; }
        public void setUsername(String username) { this.username = username; }
        public String getEmail() { return email; }
        public void setEmail(String email) { this.email = email; }
        public String getPassword() { return password; }
        public void setPassword(String password) { this.password = password; }
    }
}
