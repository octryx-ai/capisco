package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.JdbcUrl;
import ai.octryx.capisco.datamanagement.datasource.service.PooledDataSourceProvider;
import ai.octryx.capisco.querymonitor.service.MonitoredJdbc;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.function.BooleanSupplier;

/** Opens detection's read-only, pooled connection to a data source, with the configured timeout per query. */
@Component
public class SourceConnections {

    private final PooledDataSourceProvider pools;
    private final MonitoredJdbc monitored;
    private final QueryMonitorService monitoring;

    @Value("${app.ontology.detection.query-timeout-seconds:30}")
    private int timeoutSeconds = 30;

    public SourceConnections(PooledDataSourceProvider pools, MonitoredJdbc monitored, QueryMonitorService monitoring) {
        this.pools = pools;
        this.monitored = monitored;
        this.monitoring = monitoring;
    }

    public SourceQueries open(DataSource source, BooleanSupplier cancelled) {
        if (!source.isDatabaseSource()) {
            throw new IllegalArgumentException("Detection reads database sources only.");
        }
        String url = JdbcUrl.of(source.isUseCustomUrl(), source.getConnectionUrl(), source.getDriverClass(),
                source.getHost(), source.getPort(), source.getDatabase(), source.getSchema(),
                source.getAdditionalParameters());
        JdbcTemplate template = new JdbcTemplate(
                pools.forReading(source, url, source.getUsername(), source.getPassword()));
        template.setQueryTimeout(timeoutSeconds);
        template.setFetchSize(1000);
        return new SourceQueries(template, source, monitored, monitoring, cancelled);
    }
}
