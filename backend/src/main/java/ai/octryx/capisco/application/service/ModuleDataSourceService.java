package ai.octryx.capisco.application.service;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.moduleapi.ModuleDataSourceBinding;
import ai.octryx.capisco.moduleapi.ModuleDataSourceNeed;
import ai.octryx.capisco.moduleapi.ModuleDataSourceNotBoundException;
import ai.octryx.capisco.moduleapi.ModuleDataSources;
import ai.octryx.capisco.application.model.ModuleDataSourceBindingEntity;
import ai.octryx.capisco.application.repository.ModuleDataSourceBindingRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.JdbcUrl;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.PooledDataSourceProvider;
import ai.octryx.capisco.tenant.TenantFilterService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Turns a module's declared data need into tenant-scoped accessors over the platform's pooled connection.
 * The module never learns an address, a password or the raw {@code DataSource} (see {@link PlatformModuleDataAccess}).
 */
@Service
public class ModuleDataSourceService implements ModuleDataSources {

    private static final Logger log = LoggerFactory.getLogger(ModuleDataSourceService.class);

    private final List<CapiscoModuleDescriptor> descriptors;
    private final ModuleDataSourceBindingRepository bindings;
    private final DataSourceRepository dataSources;
    private final PooledDataSourceProvider pools;
    private final TenantFilterService tenantFilter;

    public ModuleDataSourceService(List<CapiscoModuleDescriptor> descriptors,
                                   ModuleDataSourceBindingRepository bindings,
                                   DataSourceRepository dataSources,
                                   PooledDataSourceProvider pools,
                                   TenantFilterService tenantFilter) {
        this.descriptors = descriptors;
        this.bindings = bindings;
        this.dataSources = dataSources;
        this.pools = pools;
        this.tenantFilter = tenantFilter;
    }

    // ------------------------------------------------------------ the needs

    /** Every need declared by an installed module, key -> declaring module. */
    public Map<String, String> declaredNeeds() {
        Map<String, String> byKey = new LinkedHashMap<>();
        for (CapiscoModuleDescriptor module : descriptors) {
            for (ModuleDataSourceNeed need : safeNeeds(module)) {
                String previous = byKey.putIfAbsent(need.key(), module.getId());
                if (previous != null && !previous.equals(module.getId())) {
                    // Refused rather than resolved: two modules asking for the
                    // same key means one binding would silently answer for both,
                    // and nobody can see which of them the operator meant.
                    log.error("Data source need '{}' is claimed by module '{}' and by module '{}' - "
                            + "the key stays bound to '{}'; one of the two has to be renamed",
                            need.key(), previous, module.getId(), previous);
                }
            }
        }
        return byKey;
    }

    /** The needs of the installed modules with the binding each currently has. */
    public List<NeedView> needsWithBindings() {
        List<NeedView> result = new ArrayList<>();
        for (CapiscoModuleDescriptor module : descriptors) {
            for (ModuleDataSourceNeed need : safeNeeds(module)) {
                ModuleDataSourceBindingEntity binding = bindings.findByNeedKey(need.key()).orElse(null);
                DataSource bound = binding == null ? null
                        : dataSources.findById(binding.getDataSourceId()).orElse(null);
                result.add(new NeedView(module.getId(), module.getName(), need.key(), need.description(),
                        bound == null ? null : bound.getId(),
                        bound == null ? null : bound.getName(),
                        bound == null ? null : bound.getSchema(),
                        binding != null && bound == null));
            }
        }
        return result;
    }

    private List<ModuleDataSourceNeed> safeNeeds(CapiscoModuleDescriptor module) {
        List<ModuleDataSourceNeed> needs = module.getDataSourceNeeds();
        return needs == null ? List.of() : needs;
    }

    // -------------------------------------------------------- the resolution

    @Override
    public ModuleDataSourceBinding require(String needKey) {
        ModuleDataSourceBindingEntity binding = bindings.findByNeedKey(needKey).orElse(null);
        if (binding == null) {
            throw new ModuleDataSourceNotBoundException(needKey,
                    "No data source is bound to '" + needKey + "'. An administrator has to pick one under "
                    + "Data Management -> Data Sources -> Module data sources"
                    + describeExpectation(needKey));
        }
        DataSource source = dataSources.findById(binding.getDataSourceId()).orElse(null);
        if (source == null) {
            throw new ModuleDataSourceNotBoundException(needKey,
                    "The data source bound to '" + needKey + "' (id " + binding.getDataSourceId()
                    + ") no longer exists. An administrator has to bind '" + needKey + "' again.");
        }
        try {
            javax.sql.DataSource pooled = pools.forValue(source, jdbcUrl(source),
                    source.getUsername(), source.getPassword());
            NamedParameterJdbcTemplate jdbc = new NamedParameterJdbcTemplate(pooled);
            return new ModuleDataSourceBinding(needKey, source.getName(), source.getSchema(),
                    new ModuleDataSourceBinding.Accessors() {
                        @Override
                        public ai.octryx.capisco.moduleapi.ModuleDataAccess tenantScoped() {
                            return PlatformModuleDataAccess.tenantScoped(needKey, source, jdbc,
                                    tenantFilter);
                        }

                        @Override
                        public ai.octryx.capisco.moduleapi.ModuleDataAccess unfiltered(
                                String reason) {
                            return PlatformModuleDataAccess.unfiltered(needKey, source, jdbc, reason);
                        }
                    });
        } catch (Exception e) {
            throw new ModuleDataSourceNotBoundException(needKey,
                    "The data source '" + source.getName() + "' bound to '" + needKey
                    + "' cannot be connected to: " + e.getMessage());
        }
    }

    @Override
    public Optional<ModuleDataSourceBinding> find(String needKey) {
        try {
            return Optional.of(require(needKey));
        } catch (ModuleDataSourceNotBoundException e) {
            return Optional.empty();
        }
    }

    /** The module's own description of the need - the operator's instruction. */
    private String describeExpectation(String needKey) {
        for (CapiscoModuleDescriptor module : descriptors) {
            for (ModuleDataSourceNeed need : safeNeeds(module)) {
                if (need.key().equals(needKey) && need.description() != null) {
                    return ". Expected: " + need.description();
                }
            }
        }
        return "";
    }

    /**
     * The address of a data source, built the way every other reader in this
     * application builds it.
     *
     * <p>{@code useCustomUrl = false} means the address is assembled from
     * host/port/database and {@code connectionUrl} is ignored - reading the
     * column instead would quietly use a stale address after somebody moved the
     * server.
     */
    /**
     * The URL of a bound data source, built by {@link JdbcUrl} only: the pool is keyed by URL, so a second variant
     * would close the other's pool.
     */
    private String jdbcUrl(DataSource ds) {
        return JdbcUrl.of(ds.isUseCustomUrl(), ds.getConnectionUrl(), ds.getDriverClass(),
                ds.getHost(), ds.getPort(), ds.getDatabase(), ds.getSchema(),
                ds.getAdditionalParameters());
    }

    // ------------------------------------------------------ administration

    @Transactional
    public NeedView bind(String needKey, Long dataSourceId, String actingUser) {
        String moduleId = declaredNeeds().get(needKey);
        if (moduleId == null) {
            throw new IllegalArgumentException("No installed module declares the data source need '"
                    + needKey + "'.");
        }
        DataSource source = dataSources.findById(dataSourceId)
                .orElseThrow(() -> new IllegalArgumentException("Data source " + dataSourceId + " does not exist."));
        ModuleDataSourceBindingEntity binding = bindings.findByNeedKey(needKey)
                .orElseGet(ModuleDataSourceBindingEntity::new);
        binding.setModuleId(moduleId);
        binding.setNeedKey(needKey);
        binding.setDataSourceId(source.getId());
        binding.setUpdatedOn(LocalDateTime.now());
        binding.setUpdatedBy(actingUser);
        bindings.save(binding);
        log.info("Data source need '{}' of module '{}' bound to data source '{}' by {}",
                needKey, moduleId, source.getName(), actingUser);
        // Read the row back through the same view the overview uses, rather than
        // assembling a second one here: two places building the same answer is
        // how the two start to differ.
        return needsWithBindings().stream()
                .filter(view -> view.key().equals(needKey))
                .findFirst()
                .orElseThrow();
    }

    @Transactional
    public void unbind(String needKey) {
        bindings.findByNeedKey(needKey).ifPresent(bindings::delete);
        log.info("Data source binding for need '{}' removed", needKey);
    }

    /** One need with whatever the operator has decided about it so far. */
    public record NeedView(String moduleId, String moduleName, String key, String description,
                           Long dataSourceId, String dataSourceName, String schema,
                           boolean dataSourceMissing) {
    }
}
