package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.appbuilder.chart.sql.ChartDialect;
import ai.octryx.capisco.connector.ConnectorRegistry;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryReader;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

/**
 * The telemetry source a page names: {@code dataset:<name>} (a dataset of the page's workspace or a Global one
 * assigned to it, with a telemetry shape) or {@code connector:<target>} (a registered target of a telemetry
 * connector, e.g. Loki or Tempo). A bare name means a dataset. Rights are checked by the paths the reads take.
 */
@Service
public class TelemetrySources {

    private final DatasetRepository datasets;
    private final DatasetSemanticsService semantics;
    private final DatasetQueryService queries;
    private final WorkspaceOwnership ownership;
    private final ObjectProvider<ConnectorRegistry> connectors;

    public TelemetrySources(DatasetRepository datasets, DatasetSemanticsService semantics, DatasetQueryService queries,
                            WorkspaceOwnership ownership, ObjectProvider<ConnectorRegistry> connectors) {
        this.datasets = datasets;
        this.semantics = semantics;
        this.queries = queries;
        this.ownership = ownership;
        this.connectors = connectors;
    }

    public TelemetryReader reader(String source, Long pageId) {
        String s = source == null ? "" : source.strip();
        if (s.isEmpty()) throw new IllegalArgumentException("Name the telemetry source.");
        if (s.startsWith("connector:")) {
            String target = s.substring("connector:".length()).strip();
            ConnectorRegistry registry = connectors.getIfAvailable();
            if (registry == null) throw new IllegalArgumentException("No connectors in this installation.");
            return registry.telemetry(target).orElseThrow(() ->
                    new IllegalArgumentException("No telemetry connector '" + target + "'."));
        }
        String name = s.startsWith("dataset:") ? s.substring("dataset:".length()).strip() : s;
        Long workspace = pageId == null ? null : ownership.workspaceOfPage(pageId);
        Dataset dataset = ownership.resolveName(OwnedKind.DATASET, name, workspace).flatMap(datasets::findById)
                .orElseThrow(() -> new IllegalArgumentException("No dataset '" + name + "' here."));
        TelemetrySettings settings = TelemetrySettings.fromJson(dataset.getTelemetry()).orElseThrow(() ->
                new IllegalArgumentException("The dataset '" + name + "' has no telemetry shape."));
        DatasetSemantics ds = semantics.semantics(dataset.getId());
        ChartDialect dialect = ChartDialect.ofDriver(ds.driverClass());
        if (dialect == null) {
            throw new IllegalArgumentException("Telemetry reads ClickHouse, PostgreSQL and Trino datasets.");
        }
        Long id = dataset.getId();
        return new DatasetTelemetryReader(ds.relation(), settings, new TelemetrySql(dialect), (sql, limit) -> run(id, sql, limit, pageId));
    }

    private List<Map<String, Object>> run(Long datasetId, String sql, int limit, Long pageId) {
        QueryRequestDTO q = new QueryRequestDTO();
        q.setQuery(sql);
        q.setLimit(limit);
        q.setOffset(0);
        q.setPageId(pageId);
        q.setQueryName("telemetry");
        var result = queries.executeQuery(datasetId, q);
        return result.getRows() == null ? List.of() : result.getRows();
    }
}
