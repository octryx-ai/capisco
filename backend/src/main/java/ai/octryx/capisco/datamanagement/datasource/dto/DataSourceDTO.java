package ai.octryx.capisco.datamanagement.datasource.dto;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.model.ExternalApiCategory;
import ai.octryx.capisco.datamanagement.datasource.model.AuthType;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

public class DataSourceDTO {
    
    private Long id;
    
    @NotBlank
    @Size(max = 100)
    private String name;
    
    @Size(max = 500)
    private String driverClass;
    
    @Size(max = 100)
    private String host;
    
    private Integer port;
    
    @Size(max = 100)
    private String database;
    
    @Size(max = 100)
    private String schema;
    
    @Size(max = 100)
    private String username;
    
    // Password only for input, never returned
    private String password;
    
    private String connectionUrl;

    private boolean useCustomUrl = false;

    /**
     * The column carrying the tenant in this source (see {@link DataSource#getTenantColumn()}). Not
     * mandatory: not every source carries tenants.
     */
    @Size(max = 64)
    @jakarta.validation.constraints.Pattern(
            // Empty is allowed (source without a TenantBindingKind) - for a
            // cleared field the form sends an empty string, not a null value.
            regexp = "^$|^[A-Za-z_][A-Za-z0-9_$]*$",
            message = "tenantColumn must be a plain column name (letters, digits, underscore)")
    private String tenantColumn;

    /** The column naming the user a row belongs to (see {@link DataSource#getUserColumn()}); same rule as tenantColumn. */
    @Size(max = 64)
    @jakarta.validation.constraints.Pattern(regexp = "^$|^[A-Za-z_][A-Za-z0-9_$]*$",
            message = "userColumn must be a plain column name (letters, digits, underscore)")
    private String userColumn;

    /**
     * Which key the tenant column carries (DATA_ID, the default, or PROPERTY - the value of the
     * tenant property named by {@link #tenantKeyProperty}), or NO_TENANT: the source holds no
     * tenant data at all and may be read by restricted users (see TenantFilterService.TENANT_FREE).
     */
    @jakarta.validation.constraints.Pattern(regexp = "^$|^(DATA_ID|PROPERTY|NO_TENANT)$",
            message = "tenantKeyKind must be DATA_ID, PROPERTY or NO_TENANT")
    private String tenantKeyKind;

    /** For tenantKeyKind PROPERTY: the key of the tenant property whose value the tenant column carries. */
    @jakarta.validation.constraints.Pattern(regexp = "^$|^[a-z][a-z0-9_]{0,63}$",
            message = "tenantKeyProperty must be a tenant property key")
    private String tenantKeyProperty;

    private Map<String, String> additionalParameters = new HashMap<>();
    
    // New fields for External Database support
    private DataSourceType sourceType = DataSourceType.DATABASE;
    
    // API credentials - password field only for input, never returned
    private String apiKey;
    private String apiSecret;
    
    @Size(max = 500)
    private String baseUrl;
    
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    private AuthType authType;
    
    @Size(max = 100)
    private String externalDatabaseName;

    // For EXTERNAL_DATABASE: indicates whether the API is SQL or KEY_VALUE
    private ExternalApiCategory externalApiCategory;
    
    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    // Constructor from entity, exclude password and API credentials by default
    public DataSourceDTO(DataSource dataSource) {
        this.id = dataSource.getId();
        this.name = dataSource.getName();
        this.driverClass = dataSource.getDriverClass();
        this.host = dataSource.getHost();
        this.port = dataSource.getPort();
        this.database = dataSource.getDatabase();
        this.schema = dataSource.getSchema();
        this.username = dataSource.getUsername();
        // Don't copy password or API credentials for security - they should be provided separately when needed
        this.connectionUrl = dataSource.getConnectionUrl();
        this.useCustomUrl = dataSource.isUseCustomUrl();
        this.tenantColumn = dataSource.getTenantColumn();
        this.userColumn = dataSource.getUserColumn();
        this.tenantKeyKind = dataSource.getTenantKeyKind();
        this.tenantKeyProperty = dataSource.getTenantKeyProperty();
        this.localOnly = dataSource.isLocalOnly();
        this.tokenFile = dataSource.getTokenFile();
        this.impersonateUser = dataSource.isImpersonateUser();
        this.additionalParameters = new HashMap<>(dataSource.getAdditionalParameters());
        
        // Copy external database fields (except sensitive credentials)
        this.sourceType = dataSource.getSourceType();
        this.baseUrl = dataSource.getBaseUrl();
        this.authType = dataSource.getAuthType();
        this.externalDatabaseName = dataSource.getExternalDatabaseName();
        this.externalApiCategory = dataSource.getExternalApiCategory();
        
        this.createdAt = dataSource.getCreatedAt();
        this.updatedAt = dataSource.getUpdatedAt();
        this.connectionMode = dataSource.getConnectionMode();
    }
    
    // Default constructor
    public DataSourceDTO() {
    }
    
    // Getters and Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDriverClass() {
        return driverClass;
    }

    public void setDriverClass(String driverClass) {
        this.driverClass = driverClass;
    }

    public String getHost() {
        return host;
    }

    public void setHost(String host) {
        this.host = host;
    }

    public Integer getPort() {
        return port;
    }

    public void setPort(Integer port) {
        this.port = port;
    }

    public String getDatabase() {
        return database;
    }

    public void setDatabase(String database) {
        this.database = database;
    }

    public String getSchema() {
        return schema;
    }

    public void setSchema(String schema) {
        this.schema = schema;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    public String getConnectionUrl() {
        return connectionUrl;
    }

    public void setConnectionUrl(String connectionUrl) {
        this.connectionUrl = connectionUrl;
    }

    public boolean isUseCustomUrl() {
        return useCustomUrl;
    }

    public void setUseCustomUrl(boolean useCustomUrl) {
        this.useCustomUrl = useCustomUrl;
    }

    public String getTenantKeyKind() {
        return tenantKeyKind;
    }

    public void setTenantKeyKind(String tenantKeyKind) {
        this.tenantKeyKind = tenantKeyKind;
    }

    public String getTenantKeyProperty() {
        return tenantKeyProperty;
    }

    public void setTenantKeyProperty(String tenantKeyProperty) {
        this.tenantKeyProperty = tenantKeyProperty;
    }

    public String getTenantColumn() {
        return tenantColumn;
    }

    public void setTenantColumn(String tenantColumn) {
        this.tenantColumn = tenantColumn;
    }

    public String getUserColumn() {
        return userColumn;
    }

    public void setUserColumn(String userColumn) {
        this.userColumn = userColumn;
    }

    public Map<String, String> getAdditionalParameters() {
        return additionalParameters;
    }

    public void setAdditionalParameters(Map<String, String> additionalParameters) {
        this.additionalParameters = additionalParameters != null ? additionalParameters : new HashMap<>();
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    // Getters and Setters for External API fields
    public DataSourceType getSourceType() {
        return sourceType;
    }

    public void setSourceType(DataSourceType sourceType) {
        this.sourceType = sourceType != null ? sourceType : DataSourceType.DATABASE;
    }

    public String getApiKey() {
        return apiKey;
    }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }

    public String getApiSecret() {
        return apiSecret;
    }

    public void setApiSecret(String apiSecret) {
        this.apiSecret = apiSecret;
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public AuthType getAuthType() {
        return authType;
    }

    public void setAuthType(AuthType authType) {
        this.authType = authType;
    }

    public String getExternalDatabaseName() {
        return externalDatabaseName;
    }

    public void setExternalDatabaseName(String externalDatabaseName) {
        this.externalDatabaseName = externalDatabaseName;
    }

    public ExternalApiCategory getExternalApiCategory() {
        return externalApiCategory;
    }

    public void setExternalApiCategory(ExternalApiCategory externalApiCategory) {
        this.externalApiCategory = externalApiCategory;
    }

    // Utility methods
    public boolean isExternalDatabase() {
        return DataSourceType.EXTERNAL_DATABASE.equals(this.sourceType);
    }

    public boolean isDatabaseSource() {
        return DataSourceType.DATABASE.equals(this.sourceType);
    }

    private String connectionMode;

    /** Never exported by the staging; see DataSource#localOnly. */
    private boolean localOnly;

    public boolean isLocalOnly() { return localOnly; }
    public void setLocalOnly(boolean localOnly) { this.localOnly = localOnly; }

    /** Trino: JWT file instead of user/password; see DataSource#tokenFile. */
    private String tokenFile;

    /** Trino: ask as the signed-in user; see DataSource#impersonateUser. */
    private boolean impersonateUser;

    public String getTokenFile() { return tokenFile; }
    public void setTokenFile(String tokenFile) { this.tokenFile = tokenFile; }

    public boolean isImpersonateUser() { return impersonateUser; }
    public void setImpersonateUser(boolean impersonateUser) { this.impersonateUser = impersonateUser; }

    public String getConnectionMode() { return connectionMode; }
    public void setConnectionMode(String connectionMode) { this.connectionMode = connectionMode; }
}
