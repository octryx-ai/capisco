package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

/** Maintains the table rules of a data source. */
@Service
public class TenantTableRuleService {

    private static final Logger log = LoggerFactory.getLogger(TenantTableRuleService.class);

    private final TenantTableRuleRepository rules;
    private final DataSourceRepository sources;
    private final TenantBindingResolver tables;

    public TenantTableRuleService(TenantTableRuleRepository rules,
                                         DataSourceRepository sources,
                                         TenantBindingResolver tables) {
        this.rules = rules;
        this.sources = sources;
        this.tables = tables;
    }

    /** The tenant property definitions, to refuse a parent key property that does not exist. */
    private ai.octryx.capisco.tenant.property.PropertyRepository tenantProperties;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setTenantProperties(ai.octryx.capisco.tenant.property.PropertyRepository tenantProperties) {
        this.tenantProperties = tenantProperties;
    }

    /** Refuses a property key whose values are not unique per tenant. */
    private TenantKeyUniqueness keyUniqueness;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setKeyUniqueness(TenantKeyUniqueness keyUniqueness) {
        this.keyUniqueness = keyUniqueness;
    }

    @Transactional(readOnly = true)
    public List<TenantTableRule> all(Long datasourceId) {
        return rules.findByDatasourceIdOrderByTableNameAsc(datasourceId);
    }

    /**
     * The tables that ran through unresolved and have no rule yet - the
     * administrator's work list.
     */
    @Transactional(readOnly = true)
    public Map<String, String> openItems(Long datasourceId) {
        return tables.unresolvedTables(datasourceId);
    }

    /**
     * The tables that were read and contain rows with an empty tenant, without "empty column means
     * global" being configured.
     */
    @Transactional(readOnly = true)
    public List<TenantBindingResolver.GlobalRowCandidate> globalRows(Long datasourceId) {
        DataSource source = sources.findById(datasourceId).orElseThrow(() ->
                new IllegalArgumentException("Data source " + datasourceId + " does not exist."));
        return tables.globalRowCandidates(source);
    }

    @Transactional
    public TenantTableRule save(Long datasourceId, TenantTableRule input) {
        DataSource source = sources.findById(datasourceId).orElseThrow(() ->
                new IllegalArgumentException("Data source " + datasourceId + " does not exist."));
        input.setDatasourceId(datasourceId);
        checkCompleteness(input);
        checkAgainstSource(source, input);

        // One table, one rule: otherwise which one applies depends on the
        // order - and that is nowhere defined.
        TenantTableRule existing = rules.findByDatasourceAndTableName(datasourceId, input.getTableName()).orElse(null);
        // Switching the parent key to a tenant property: only while every tenant
        // holds its own value - a shared value would join two tenants' rows.
        TenantKeyKind kind = TenantKeyKind.from(input.getParentKeyKind(), input.getParentKeyProperty());
        if (keyUniqueness != null && kind.isProperty() && (existing == null
                || !kind.equals(TenantKeyKind.from(existing.getParentKeyKind(), existing.getParentKeyProperty())))) {
            keyUniqueness.requireUniqueValues(kind.propertyKey());
        }
        if (existing != null && !existing.getId().equals(input.getId())) {
            input.setId(existing.getId());
        }
        TenantTableRule saved = rules.save(input);
        tables.forget(datasourceId);
        log.info("Tenant rule for table '{}' of data source {} saved: {}{}",
                saved.getTableName(), source.getName(), saved.getBindingKind(),
                saved.isGlobalRows() ? ", an empty tenant column applies to all" : "");
        return saved;
    }

    @Transactional
    public void delete(Long datasourceId, Long ruleId) {
        rules.findById(ruleId)
                .filter(r -> datasourceId.equals(r.getDatasourceId()))
                .ifPresent(rules::delete);
        tables.forget(datasourceId);
    }

    /** A parent rule without a path to the parent record is not a rule but a hole. */
    private void checkCompleteness(TenantTableRule rule) {
        // "Empty tenant column means global" presupposes that a tenant condition is built at all.
        if (rule.isGlobalRows() && rule.getBindingKind() == TenantBindingKind.NO_TENANT) {
            throw new IllegalArgumentException("For a table without a TenantBindingKind one cannot"
                    + " additionally configure that empty tenant rows count as global -"
                    + " nothing is filtered there anyway.");
        }
        // The key kind of the parent record: refused here, with a message, when
        // it cannot be read - read later it would match no tenant at all.
        if (rule.getParentKeyKind() != null) {
            TenantKeyKind.check(rule.getParentKeyKind(), rule.getParentKeyProperty(),
                    tenantProperties != null ? tenantProperties::existsByKey : null);
        }
        if (!TenantKeyKind.PROPERTY_NAME.equalsIgnoreCase(
                rule.getParentKeyKind() == null ? "" : rule.getParentKeyKind().trim())) {
            rule.setParentKeyProperty(null);
        }
        if (rule.getBindingKind() != TenantBindingKind.PARENT_ROW) {
            return;
        }
        if (rule.getLocalColumn() == null || rule.getParentTable() == null
                || rule.getParentKeyColumn() == null) {
            throw new IllegalArgumentException("The path over the parent record needs three"
                    + " details: the column of this table, the parent table and its"
                    + " key column.");
        }
    }

    /** Checks whether the named columns really exist in the source. Not reachable does not mean rejected. */
    private void checkAgainstSource(DataSource source, TenantTableRule rule) {
        if (rule.getBindingKind() == TenantBindingKind.NO_TENANT) {
            return;
        }
        String tenantColumn = source.getTenantColumn();
        if (rule.getBindingKind() == TenantBindingKind.OWN_COLUMN) {
            String column = rule.getLocalColumn() != null ? rule.getLocalColumn() : tenantColumn;
            reject(source, rule.getTableName(), column,
                    "The table '" + rule.getTableName() + "' has no column '" + column + "'.");
            checkGlobalRows(source, rule, rule.getTableName(), column);
            return;
        }
        reject(source, rule.getTableName(), rule.getLocalColumn(),
                "The table '" + rule.getTableName() + "' has no column '"
                        + rule.getLocalColumn() + "'.");
        reject(source, rule.getParentTable(), rule.getParentKeyColumn(),
                "The parent table '" + rule.getParentTable() + "' has no column '"
                        + rule.getParentKeyColumn() + "'.");
        String parentTenantColumn = rule.getParentTenantColumn() != null
                ? rule.getParentTenantColumn() : tenantColumn;
        reject(source, rule.getParentTable(), parentTenantColumn,
                "The parent table '" + rule.getParentTable() + "' has no tenant column '"
                        + parentTenantColumn + "'.");
        if (rule.getParentFilterColumn() != null) {
            reject(source, rule.getParentTable(), rule.getParentFilterColumn(),
                    "The parent table '" + rule.getParentTable() + "' has no column '"
                            + rule.getParentFilterColumn() + "'.");
        }
        checkGlobalRows(source, rule, rule.getParentTable(), parentTenantColumn);
    }

    /**
     * "Empty tenant column means global" only where it CAN be empty. On a column with {@code NOT
     * NULL} there is no global row - the setting would be decoration.
     */
    private void checkGlobalRows(DataSource source, TenantTableRule rule,
                                     String table, String column) {
        if (!rule.isGlobalRows() || table == null || column == null) {
            return;
        }
        if (Boolean.FALSE.equals(tables.isNullable(source, table, column))) {
            throw new IllegalArgumentException("The column '" + column + "' of the table '" + table
                    + "' does not allow NULL - a global row cannot exist there."
                    + " The setting 'an empty tenant column applies to all' would have no effect"
                    + " and would only take effect if the column were made nullable later.");
        }
    }

    private void reject(DataSource source, String table, String column, String message) {
        if (table == null || column == null) {
            return;
        }
        if (Boolean.FALSE.equals(tables.hasColumn(source, table, column))) {
            throw new IllegalArgumentException(message);
        }
    }
}
