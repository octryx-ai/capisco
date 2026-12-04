package ai.octryx.capisco.reports.check;

import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.tenant.TenantTableRuleRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/** The report check's view of datasets and data sources, from the database. */
@Component
public class ReportCheckSources implements ReportCheckService.Sources {

    private final DatasetRepository datasets;
    private final DataSourceRepository dataSources;
    private final TenantTableRuleRepository rules;

    public ReportCheckSources(DatasetRepository datasets, DataSourceRepository dataSources, TenantTableRuleRepository rules) {
        this.datasets = datasets;
        this.dataSources = dataSources;
        this.rules = rules;
    }

    @Override
    @Transactional(readOnly = true)
    public List<DataSource> ofDataset(Long id) {
        return id == null ? List.of() : datasets.findById(id).map(d -> new ArrayList<>(d.getAllDataSources())).map(l -> (List<DataSource>) l).orElse(List.of());
    }

    @Override
    @Transactional(readOnly = true)
    public DataSource byKey(String key) {
        return key == null ? null : dataSources.findFirstByExternalDatabaseName(key).orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean hasTableRules(Long id) {
        return id != null && !rules.findByDatasourceIdOrderByTableNameAsc(id).isEmpty();
    }
}
