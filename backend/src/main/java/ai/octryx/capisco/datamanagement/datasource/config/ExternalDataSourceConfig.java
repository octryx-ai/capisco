package ai.octryx.capisco.datamanagement.datasource.config;

import java.util.List;
import java.util.Map;

/**
 * Configuration class for external datasource definitions. This class represents the structure of
 * external datasources defined in external-datasources.yaml configuration file.
 */
public class ExternalDataSourceConfig {
    
    private String name;
    private String type;
    private String baseUrl;
    private String apiVersion;
    private String description;
    private Map<String, String> endpoints;
    private String authType;
    private RateLimits rateLimits;
    private int connectionTimeout;
    private int readTimeout;
    private List<String> features;
    
    // Default constructor
    public ExternalDataSourceConfig() {
    }
    
    // Getters and Setters
    public String getName() {
        return name;
    }
    
    public void setName(String name) {
        this.name = name;
    }
    
    public String getType() {
        return type;
    }
    
    public void setType(String type) {
        this.type = type;
    }
    
    public String getBaseUrl() {
        return baseUrl;
    }
    
    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }
    
    public String getApiVersion() {
        return apiVersion;
    }
    
    public void setApiVersion(String apiVersion) {
        this.apiVersion = apiVersion;
    }
    
    public String getDescription() {
        return description;
    }
    
    public void setDescription(String description) {
        this.description = description;
    }
    
    public Map<String, String> getEndpoints() {
        return endpoints;
    }
    
    public void setEndpoints(Map<String, String> endpoints) {
        this.endpoints = endpoints;
    }
    
    public String getAuthType() {
        return authType;
    }
    
    public void setAuthType(String authType) {
        this.authType = authType;
    }
    
    public RateLimits getRateLimits() {
        return rateLimits;
    }
    
    public void setRateLimits(RateLimits rateLimits) {
        this.rateLimits = rateLimits;
    }
    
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
    
    public List<String> getFeatures() {
        return features;
    }
    
    public void setFeatures(List<String> features) {
        this.features = features;
    }
    
    /**
     * Rate limiting configuration for external API calls
     */
    public static class RateLimits {
        private int requestsPerMinute;
        private int burstLimit;
        
        public RateLimits() {
        }
        
        public int getRequestsPerMinute() {
            return requestsPerMinute;
        }
        
        public void setRequestsPerMinute(int requestsPerMinute) {
            this.requestsPerMinute = requestsPerMinute;
        }
        
        public int getBurstLimit() {
            return burstLimit;
        }
        
        public void setBurstLimit(int burstLimit) {
            this.burstLimit = burstLimit;
        }
    }
}