package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.config.ExternalDataSourceConfig;
import ai.octryx.capisco.datamanagement.datasource.config.ExternalDataSourceProperties;
import ai.octryx.capisco.datamanagement.datasource.config.ExternalDataSourceSettings;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Service for managing external datasource configurations. This service provides access to external
 * datasource definitions loaded from the external-datasources.yaml configuration file and manages
 * their lifecycle.
 */
@Service
public class ExternalDataSourceConfigService {
    
    private static final Logger logger = LoggerFactory.getLogger(ExternalDataSourceConfigService.class);
    
    private final ExternalDataSourceProperties properties;
    private final ExternalDataSourceSettings settings;
    
    @Autowired
    public ExternalDataSourceConfigService(
            ExternalDataSourceProperties properties,
            ExternalDataSourceSettings settings) {
        this.properties = properties;
        this.settings = settings;
        
        logConfigurationSummary();
    }
    
    /**
     * Get all available external datasource configurations
     * 
     * @return Map of datasource key to configuration
     */
    public Map<String, ExternalDataSourceConfig> getAllConfigurations() {
        return properties.getDatasources();
    }
    
    /** Get a specific external datasource configuration by key */
    public Optional<ExternalDataSourceConfig> getConfiguration(String key) {
        ExternalDataSourceConfig config = properties.getDatasource(key);
        return Optional.ofNullable(config);
    }
    
    /**
     * Get all available datasource keys
     * 
     * @return List of all configured datasource keys
     */
    public List<String> getAvailableKeys() {
        return properties.getAvailableKeys().stream()
                .sorted()
                .collect(Collectors.toList());
    }
    
    /** Get configurations by type (e.g., "POSTGRESQL_API", "REDIS_API") */
    public List<ExternalDataSourceConfig> getConfigurationsByType(String type) {
        return properties.getDatasources().values().stream()
                .filter(config -> type.equals(config.getType()))
                .collect(Collectors.toList());
    }
    
    /** Check if a datasource configuration exists */
    public boolean hasConfiguration(String key) {
        return properties.hasDatasource(key);
    }
    
    /** The global settings for external data sources. */
    public ExternalDataSourceSettings getSettings() {
        return settings;
    }
    
    /** Get effective timeout settings for a datasource (config-specific or defaults) */
    public int[] getEffectiveTimeouts(ExternalDataSourceConfig config) {
        int connectionTimeout = config.getConnectionTimeout() > 0 
            ? config.getConnectionTimeout() 
            : settings.getDefaults().getConnectionTimeout();
            
        int readTimeout = config.getReadTimeout() > 0 
            ? config.getReadTimeout() 
            : settings.getDefaults().getReadTimeout();
            
        return new int[]{connectionTimeout, readTimeout};
    }
    
    /** Validate a datasource configuration */
    public boolean validateConfiguration(ExternalDataSourceConfig config) {
        if (config == null) {
            logger.warn("Configuration is null");
            return false;
        }
        
        if (config.getName() == null || config.getName().trim().isEmpty()) {
            logger.warn("Configuration name is required");
            return false;
        }
        
        if (config.getType() == null || config.getType().trim().isEmpty()) {
            logger.warn("Configuration type is required");
            return false;
        }
        
        if (config.getBaseUrl() == null || config.getBaseUrl().trim().isEmpty()) {
            logger.warn("Configuration baseUrl is required");
            return false;
        }
        
        if (config.getAuthType() == null || config.getAuthType().trim().isEmpty()) {
            logger.warn("Configuration authType is required");
            return false;
        }
        
        // Validate HTTPS requirement if enabled
        if (settings.getSecurity().isRequireHttps() && !config.getBaseUrl().startsWith("https://")) {
            logger.warn("HTTPS is required but baseUrl does not use HTTPS: {}", config.getBaseUrl());
            return false;
        }
        
        return true;
    }
    
    /**
     * Get a summary of loaded configurations for logging
     * 
     * @return Configuration summary string
     */
    public String getConfigurationSummary() {
        Map<String, ExternalDataSourceConfig> configs = properties.getDatasources();
        
        if (configs.isEmpty()) {
            return "No external datasource configurations loaded";
        }
        
        StringBuilder summary = new StringBuilder();
        summary.append(String.format("Loaded %d external datasource configuration(s):\n", configs.size()));
        
        configs.forEach((key, config) -> {
            summary.append(String.format("  - %s: %s (%s) at %s\n", 
                key, config.getName(), config.getType(), config.getBaseUrl()));
        });
        
        return summary.toString();
    }
    
    /**
     * Log the configuration summary at startup
     */
    private void logConfigurationSummary() {
        logger.info(getConfigurationSummary());
        
        // Log global settings
        ExternalDataSourceSettings.Defaults defaults = settings.getDefaults();
        logger.info("External datasource defaults: connectionTimeout={}ms, readTimeout={}ms, maxRetries={}", 
            defaults.getConnectionTimeout(), defaults.getReadTimeout(), defaults.getMaxRetries());
            
        ExternalDataSourceSettings.Security security = settings.getSecurity();
        logger.info("External datasource security: encryptApiKeys={}, requireHttps={}", 
            security.isEncryptApiKeys(), security.isRequireHttps());
    }
}