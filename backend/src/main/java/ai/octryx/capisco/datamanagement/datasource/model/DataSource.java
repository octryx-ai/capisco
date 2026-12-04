package ai.octryx.capisco.datamanagement.datasource.model;

import ai.octryx.capisco.util.EncryptDecryptConverter;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "datasources")
public class DataSource {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 100)
    @Column(unique = true, nullable = false)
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

    // Change field name from "passwordEncrypted" to "password" to match working implementation
    @Convert(converter = EncryptDecryptConverter.class)
    @Size(max = 255)
    @Column(name = "password_encrypted")
    private String password;

    @Column(length = 1000)
    private String connectionUrl;

    /**
     * The column that carries the tenant in this data source. If it is set, the server appends the
     * condition "column IN (visible tenants)" to EVERY query on this data source - independently of
     * what stands in the page.
     */
    @Column(name = "tenant_column", length = 64)
    private String tenantColumn;

    /**
     * In WHICH key kind the tenant column of this source carries its values. The column alone is
     * not enough.
     */
    @Column(name = "tenant_key_kind", length = 32)
    private String tenantKeyKind;

    /**
     * For {@code tenantKeyKind = PROPERTY}: the key of the tenant property whose
     * value the tenant column carries. A key, not an id - it is stable and the
     * same in every installation, so it travels with a staging package.
     */
    @Column(name = "tenant_key_property", length = 64)
    private String tenantKeyProperty;

    /**
     * The column that names the signed-in user a row belongs to - for data that belongs to one
     * person rather than to a tenant (a end customer's own accounts in an self-service page).
     */
    @Column(name = "user_column", length = 64)
    private String userColumn;

    @Column(columnDefinition = "boolean default false")
    private boolean useCustomUrl = false;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "datasource_parameters",
                   joinColumns = @JoinColumn(name = "datasource_id"))
    @MapKeyColumn(name = "param_key")
    @Column(name = "param_value")
    private Map<String, String> additionalParameters = new HashMap<>();

    // New fields for External API support
    @Enumerated(EnumType.STRING)
    @Column(name = "source_type", nullable = false)
    private DataSourceType sourceType = DataSourceType.DATABASE;

    /** The only connection path: the backend connects to the source itself. */
    public static final String DIRECT = "DIRECT";

    /** Connection path of the source; {@link #DIRECT} is the only supported one. */
    @Column(name = "connection_mode")
    private String connectionMode = DIRECT;

    @Convert(converter = EncryptDecryptConverter.class)
    @Size(max = 500)
    @Column(name = "api_key")
    private String apiKey;

    @Convert(converter = EncryptDecryptConverter.class)
    @Size(max = 500)
    @Column(name = "api_secret")
    private String apiSecret;

    @Size(max = 500)
    @Column(name = "base_url")
    private String baseUrl;

    @Enumerated(EnumType.STRING)
    @Column(name = "auth_type")
    private AuthType authType;

    @Size(max = 100)
    @Column(name = "external_database_name")
    private String externalDatabaseName; // postgresql, redis, elasticsearch, mongodb, etc.

    @Enumerated(EnumType.STRING)
    @Column(name = "external_api_category")
    private ExternalApiCategory externalApiCategory; // SQL or KEY_VALUE for EXTERNAL_DATABASE

    @Column(updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    /**
     * Stable identifier across installations (staging). The name may change -
     * a renamed source is still the same source, with its address, parameters
     * and password intact in every environment.
     */
    @Column(name = "uuid", length = 36)
    private String uuid;

    /**
     * "Local only": this source never leaves this installation - the staging
     * export leaves it out (and what stands on it), and a mirrored import in
     * the other environments removes it there. The flag itself does not travel.
     */
    @Column(name = "local_only", nullable = false, columnDefinition = "boolean default false")
    private boolean localOnly = false;

    /**
     * Trino only: sign in with the JWT in this file (read anew for every
     * connection) instead of user and password. See TrinoAccess.
     */
    @Column(name = "token_file", length = 500)
    private String tokenFile;

    /**
     * Trino only: ask as the signed-in user (session user), so Trino's rules
     * apply per user. Without a signed-in user the principal asks itself.
     */
    @Column(name = "impersonate_user", nullable = false, columnDefinition = "boolean default false")
    private boolean impersonateUser = false;

    public String getTokenFile() { return tokenFile; }
    public void setTokenFile(String tokenFile) { this.tokenFile = tokenFile; }

    public boolean isImpersonateUser() { return impersonateUser; }
    public void setImpersonateUser(boolean impersonateUser) { this.impersonateUser = impersonateUser; }

    public String getUuid() { return uuid; }
    public void setUuid(String uuid) { this.uuid = uuid; }

    public boolean isLocalOnly() { return localOnly; }
    public void setLocalOnly(boolean localOnly) { this.localOnly = localOnly; }

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    // Constructors
    public DataSource() {
    }

    public DataSource(String name, String driverClass) {
        this.name = name;
        this.driverClass = driverClass;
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

    // Utility methods for External Database sources
    public boolean isExternalDatabase() {
        return DataSourceType.EXTERNAL_DATABASE.equals(this.sourceType);
    }

    public boolean isDatabaseSource() {
        return DataSourceType.DATABASE.equals(this.sourceType);
    }

    public String getConnectionMode() {
        return connectionMode != null ? connectionMode : DIRECT;
    }

    public void setConnectionMode(String connectionMode) {
        this.connectionMode = connectionMode;
    }

    public String getTenantColumn() {
        return tenantColumn;
    }

    public void setTenantColumn(String tenantColumn) {
        this.tenantColumn = tenantColumn;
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

    public String getUserColumn() {
        return userColumn;
    }

    public void setUserColumn(String userColumn) {
        this.userColumn = userColumn;
    }
}
