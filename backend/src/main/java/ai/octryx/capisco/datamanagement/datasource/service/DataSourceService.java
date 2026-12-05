package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.dto.DataSourceDTO;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.config.ExternalDataSourceConfig;
import ai.octryx.capisco.util.SecretEncryption;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class DataSourceService {
    private static final Logger logger = LoggerFactory.getLogger(DataSourceService.class);

    private final DataSourceRepository dataSourceRepository;
    private final SecretEncryption encryptionUtil;
    private final ExternalDataSourceConfigService externalConfigService;
    private final DataSourceConnectionTester tester;
    private final DataSourceReferences references;
    private final PooledDataSourceProvider pools;

    @Autowired
    public DataSourceService(DataSourceRepository dataSourceRepository,
                           SecretEncryption encryptionUtil,
                           ExternalDataSourceConfigService externalConfigService,
                           KeyValueService keyValueService,
                           QueueService queueService,
                           ai.octryx.capisco.environment.EnvironmentVariableService variables,
                           DataSourceReferences references,
                           PooledDataSourceProvider pools) {
        this.dataSourceRepository = dataSourceRepository;
        this.references = references;
        this.pools = pools;
        this.encryptionUtil = encryptionUtil;
        this.externalConfigService = externalConfigService;
        this.tester = new DataSourceConnectionTester(dataSourceRepository, keyValueService, queueService,
                variables, this::updateDataSourceFromDTO);
    }

    /** The tenant property definitions, to refuse a tenant key property that does not exist. */
    private ai.octryx.capisco.tenant.property.PropertyRepository tenantProperties;

    @Autowired(required = false)
    public void setTenantProperties(ai.octryx.capisco.tenant.property.PropertyRepository tenantProperties) {
        this.tenantProperties = tenantProperties;
    }

    /** Refuses a property key whose values are not unique per tenant. */
    private ai.octryx.capisco.tenant.TenantKeyUniqueness keyUniqueness;

    @Autowired(required = false)
    public void setKeyUniqueness(ai.octryx.capisco.tenant.TenantKeyUniqueness keyUniqueness) {
        this.keyUniqueness = keyUniqueness;
    }

    /**
     * Switching a source to a tenant property as tenant key: only while every tenant holds its own
     * value - a value shared by two tenants would show each of them the other's rows.
     */
    private void checkTenantKeyUnique(DataSource before, DataSourceDTO dto) {
        if (keyUniqueness == null || dto.getTenantKeyKind() == null) {
            return;
        }
        var next = ai.octryx.capisco.tenant.TenantKeyKind.from(dto.getTenantKeyKind().trim(),
                dto.getTenantKeyProperty() != null ? dto.getTenantKeyProperty().trim() : null);
        if (!next.isProperty()) {
            return;
        }
        var previous = before == null ? null
                : ai.octryx.capisco.tenant.TenantKeyKind.from(before.getTenantKeyKind(), before.getTenantKeyProperty());
        if (!next.equals(previous)) {
            keyUniqueness.requireUniqueValues(next.propertyKey());
        }
    }

    @Transactional(readOnly = true)
    public List<DataSourceDTO> getAllDataSources() {
        return dataSourceRepository.findAll().stream()
                .map(DataSourceDTO::new)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public DataSourceDTO getDataSourceById(Long id) {
        return dataSourceRepository.findById(id)
                .map(DataSourceDTO::new)
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + id));
    }

    @Transactional
    public DataSourceDTO createDataSource(DataSourceDTO dto) {
        if (dataSourceRepository.existsByName(dto.getName())) {
            throw new IllegalArgumentException("DataSource with name '" + dto.getName() + "' already exists.");
        }
        DataSourceFields.validate(dto);
        DataSource dataSource = new DataSource();
        checkTenantKeyUnique(null, dto);
        updateDataSourceFromDTO(dataSource, dto);
        DataSourceFields.applyCredentials(dataSource, dto);
        if (dto.getSourceType() == DataSourceType.DATABASE && !dto.isUseCustomUrl()) {
            dataSource.setConnectionUrl(DataSourceConnectionTester.buildConnectionUrl(dto));
        }
        return new DataSourceDTO(dataSourceRepository.save(dataSource));
    }

    @Transactional
    public DataSourceDTO updateDataSource(Long id, DataSourceDTO dto) {
        DataSource existingDataSource = dataSourceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + id));
        Optional<DataSource> conflictingDataSource = dataSourceRepository.findByNameAndIdNot(dto.getName(), id);
        if (conflictingDataSource.isPresent()) {
            throw new IllegalArgumentException("Another DataSource with name '" + dto.getName() + "' already exists.");
        }
        DataSourceFields.validate(dto);
        checkTenantKeyUnique(existingDataSource, dto);
        updateDataSourceFromDTO(existingDataSource, dto);
        DataSourceFields.applyCredentials(existingDataSource, dto);
        if (dto.getSourceType() == DataSourceType.DATABASE && !dto.isUseCustomUrl()) {
            existingDataSource.setConnectionUrl(DataSourceConnectionTester.buildConnectionUrl(dto));
        }
        return new DataSourceDTO(dataSourceRepository.save(existingDataSource));
    }

    /** Refuses while datasets, workflows or module bindings use the source; its query log goes with it. */
    @Transactional
    public void deleteDataSource(Long id) {
        if (!dataSourceRepository.existsById(id)) {
            throw new EntityNotFoundException("DataSource not found with id: " + id);
        }
        references.prepareDeletion(id);
        dataSourceRepository.deleteById(id);
        pools.forget(id);
    }

    /** Tests the connection described by the DTO, before it is saved. */
    public Map<String, Object> testConnection(DataSourceDTO dto) {
        return tester.testConnection(dto);
    }

    /** Tests a stored data source, with the given password or the stored one. */
    public Map<String, Object> testExistingConnection(Long id, String password) {
        return tester.testExistingConnection(id, password);
    }

    private void updateDataSourceFromDTO(DataSource dataSource, DataSourceDTO dto) {
        DataSourceFields.apply(dataSource, dto, tenantProperties);
    }

    @Transactional(readOnly = true)
    public Map<String, ExternalDataSourceConfig> getAvailableExternalConfigurations() {
        return externalConfigService.getAllConfigurations();
    }

    @Transactional(readOnly = true)
    public List<String> getAvailableExternalKeys() {
        return externalConfigService.getAvailableKeys();
    }

    @Transactional(readOnly = true)
    public Optional<ExternalDataSourceConfig> getExternalConfiguration(String key) {
        return externalConfigService.getConfiguration(key);
    }
}
