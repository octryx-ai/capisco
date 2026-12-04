package ai.octryx.capisco.auth.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotNull;

@Entity
@Table(name = "auth_settings")
public class AuthSetting {

    @Id
    @NotNull
    @Column(length = 50)
    private String key;

    @Column(length = 500)  // Allow longer values for more complex settings
    private String value;

    @Column(length = 100)
    private String description;

    // Default constructor
    public AuthSetting() {
    }

    // Constructor with fields
    public AuthSetting(String key, String value) {
        this.key = key;
        this.value = value;
    }

    public AuthSetting(String key, String value, String description) {
        this.key = key;
        this.value = value;
        this.description = description;
    }

    // Getters and Setters
    public String getKey() {
        return key;
    }

    public void setKey(String key) {
        this.key = key;
    }

    public String getValue() {
        return value;
    }

    public void setValue(String value) {
        this.value = value;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    @Override
    public String toString() {
        return "AuthSetting{" +
                "key='" + key + '\'' +
                ", value='" + value + '\'' +
                '}';
    }
}
