package ai.octryx.capisco.script.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

import java.util.HashMap;
import java.util.Map;

/** Per-language script settings from {@code app.script.languages}. */
@Configuration
@ConfigurationProperties(prefix = "app.script")
public class ScriptSecurityConfig {
    private Map<String, LanguageConfig> languages = new HashMap<>();

    public Map<String, LanguageConfig> getLanguages() {
        return languages;
    }

    public void setLanguages(Map<String, LanguageConfig> languages) {
        this.languages = languages;
    }

    /** Lower-cased lookup that resolves {@code inherit-from}; null when unknown. */
    public LanguageConfig getLanguageConfig(String language) {
        if (language == null) return null;

        String normalizedLanguage = language.toLowerCase();
        LanguageConfig config = languages.get(normalizedLanguage);

        if (config == null) return null;

        if (config.getInheritFrom() != null && !config.getInheritFrom().equals(normalizedLanguage)) {
            LanguageConfig parentConfig = languages.get(config.getInheritFrom().toLowerCase());
            if (parentConfig != null) {
                return mergeConfigs(config, parentConfig);
            }
        }

        return config;
    }

    /** The child's enabled flag always wins; its limits win when positive. */
    private LanguageConfig mergeConfigs(LanguageConfig child, LanguageConfig parent) {
        LanguageConfig merged = new LanguageConfig();
        merged.setEnabled(child.isEnabled());
        merged.setTimeoutSeconds(child.getTimeoutSeconds() > 0 ? child.getTimeoutSeconds() : parent.getTimeoutSeconds());
        merged.setMaxStatements(child.getMaxStatements() > 0 ? child.getMaxStatements() : parent.getMaxStatements());
        return merged;
    }

    public static class LanguageConfig {
        private boolean enabled = false;
        private String inheritFrom;
        private int timeoutSeconds = 10;
        /** Statements one run may execute (JavaScript); stops tight loops before the timeout. */
        private long maxStatements = 50_000_000L;

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getInheritFrom() {
            return inheritFrom;
        }

        public void setInheritFrom(String inheritFrom) {
            this.inheritFrom = inheritFrom;
        }

        public int getTimeoutSeconds() {
            return timeoutSeconds;
        }

        public void setTimeoutSeconds(int timeoutSeconds) {
            this.timeoutSeconds = timeoutSeconds;
        }

        public long getMaxStatements() {
            return maxStatements;
        }

        public void setMaxStatements(long maxStatements) {
            this.maxStatements = maxStatements;
        }
    }
}
