package ai.octryx.capisco.datamanagement.datasource.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

/**
 * Configuration properties for external datasources loaded from YAML. This class binds to the
 * 'rest.datasources' section in external-datasources.yaml and provides access to all configured
 * external datasource definitions.
 */
@Component
@ConfigurationProperties(prefix = "rest")
public class ExternalDataSourceProperties {
    
    private Map<String, ExternalDataSourceConfig> datasources = new HashMap<>();
    
    public ExternalDataSourceProperties() {
    }
    
    public Map<String, ExternalDataSourceConfig> getDatasources() {
        return datasources;
    }
    
    public void setDatasources(Map<String, ExternalDataSourceConfig> datasources) {
        this.datasources = datasources != null ? datasources : new HashMap<>();
    }
    
    /** Get a specific external datasource configuration by key */
    public ExternalDataSourceConfig getDatasource(String key) {
        return datasources.get(key);
    }
    
    /** Check if a datasource configuration exists */
    public boolean hasDatasource(String key) {
        return datasources.containsKey(key);
    }
    
    /**
     * Get all available datasource keys
     * 
     * @return Set of all configured datasource keys
     */
    public java.util.Set<String> getAvailableKeys() {
        return datasources.keySet();
    }
}