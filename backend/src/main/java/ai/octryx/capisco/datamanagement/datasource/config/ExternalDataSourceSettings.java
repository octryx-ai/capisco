package ai.octryx.capisco.datamanagement.datasource.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Global settings for external datasource behavior. This class binds to the 'external-datasource'
 * section in external-datasources.yaml and provides global configuration for external datasource
 * handling.
 */
@Component
@ConfigurationProperties(prefix = "external-datasource")
public class ExternalDataSourceSettings {
    
    private Defaults defaults = new Defaults();
    private CircuitBreaker circuitBreaker = new CircuitBreaker();
    private Security security = new Security();
    private Monitoring monitoring = new Monitoring();
    
    public ExternalDataSourceSettings() {
    }
    
    // Getters and Setters
    public Defaults getDefaults() {
        return defaults;
    }
    
    public void setDefaults(Defaults defaults) {
        this.defaults = defaults != null ? defaults : new Defaults();
    }
    
    public CircuitBreaker getCircuitBreaker() {
        return circuitBreaker;
    }
    
    public void setCircuitBreaker(CircuitBreaker circuitBreaker) {
        this.circuitBreaker = circuitBreaker != null ? circuitBreaker : new CircuitBreaker();
    }
    
    public Security getSecurity() {
        return security;
    }
    
    public void setSecurity(Security security) {
        this.security = security != null ? security : new Security();
    }
    
    public Monitoring getMonitoring() {
        return monitoring;
    }
    
    public void setMonitoring(Monitoring monitoring) {
        this.monitoring = monitoring != null ? monitoring : new Monitoring();
    }
    
    /**
     * Default timeout and retry settings
     */
    public static class Defaults {
        private int connectionTimeout = 30000;
        private int readTimeout = 60000;
        private int maxRetries = 3;
        private int retryDelay = 1000;
        
        // Getters and Setters
        public int getConnectionTimeout() {
            return connectionTimeout;
        }
        
        public void setConnectionTimeout(int connectionTimeout) {
            this.connectionTimeout = connectionTimeout;
        }
        
        public int getReadTimeout() {
            return readTimeout;
        }
        
        public void setReadTimeout(int readTimeout) {
            this.readTimeout = readTimeout;
        }
        
        public int getMaxRetries() {
            return maxRetries;
        }
        
        public void setMaxRetries(int maxRetries) {
            this.maxRetries = maxRetries;
        }
        
        public int getRetryDelay() {
            return retryDelay;
        }
        
        public void setRetryDelay(int retryDelay) {
            this.retryDelay = retryDelay;
        }
    }
    
    /**
     * Circuit breaker configuration
     */
    public static class CircuitBreaker {
        private int failureThreshold = 5;
        private int recoveryTimeout = 30000;
        private int halfOpenMaxCalls = 3;
        
        // Getters and Setters
        public int getFailureThreshold() {
            return failureThreshold;
        }
        
        public void setFailureThreshold(int failureThreshold) {
            this.failureThreshold = failureThreshold;
        }
        
        public int getRecoveryTimeout() {
            return recoveryTimeout;
        }
        
        public void setRecoveryTimeout(int recoveryTimeout) {
            this.recoveryTimeout = recoveryTimeout;
        }
        
        public int getHalfOpenMaxCalls() {
            return halfOpenMaxCalls;
        }
        
        public void setHalfOpenMaxCalls(int halfOpenMaxCalls) {
            this.halfOpenMaxCalls = halfOpenMaxCalls;
        }
    }
    
    /**
     * Security configuration
     */
    public static class Security {
        private boolean encryptApiKeys = true;
        private int maxApiKeyLength = 500;
        private boolean requireHttps = true;
        
        // Getters and Setters
        public boolean isEncryptApiKeys() {
            return encryptApiKeys;
        }
        
        public void setEncryptApiKeys(boolean encryptApiKeys) {
            this.encryptApiKeys = encryptApiKeys;
        }
        
        public int getMaxApiKeyLength() {
            return maxApiKeyLength;
        }
        
        public void setMaxApiKeyLength(int maxApiKeyLength) {
            this.maxApiKeyLength = maxApiKeyLength;
        }
        
        public boolean isRequireHttps() {
            return requireHttps;
        }
        
        public void setRequireHttps(boolean requireHttps) {
            this.requireHttps = requireHttps;
        }
    }
    
    /**
     * Monitoring and logging configuration
     */
    public static class Monitoring {
        private boolean metricsEnabled = true;
        private int healthCheckInterval = 300000;
        private boolean logRequests = true;
        
        // Getters and Setters
        public boolean isMetricsEnabled() {
            return metricsEnabled;
        }
        
        public void setMetricsEnabled(boolean metricsEnabled) {
            this.metricsEnabled = metricsEnabled;
        }
        
        public int getHealthCheckInterval() {
            return healthCheckInterval;
        }
        
        public void setHealthCheckInterval(int healthCheckInterval) {
            this.healthCheckInterval = healthCheckInterval;
        }
        
        public boolean isLogRequests() {
            return logRequests;
        }
        
        public void setLogRequests(boolean logRequests) {
            this.logRequests = logRequests;
        }
    }
}