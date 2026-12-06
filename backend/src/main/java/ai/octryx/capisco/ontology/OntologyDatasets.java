package ai.octryx.capisco.ontology;

import ai.octryx.capisco.datamanagement.dataset.dto.DatasetColumnDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.DatasetDTO;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.ontology.model.ObjectProperty;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * The datasets the ontology stands on, by name inside the ontology's workspace (its own or Global ones assigned to
 * it): looked up for checks and the runtime, created in that workspace when accepted.
 */
@Service
public class OntologyDatasets {

    /**
     * What the ontology needs to know about a dataset: where its rows come from (table or query) and its column types
     * by lower-case name, empty when the dataset lists no columns.
     */
    public record DatasetRef(Long id, String name, String tableName, String query, Map<String, String> columnTypes) {
        public boolean knowsColumn(String column) {
            return columnTypes.isEmpty() || (column != null && columnTypes.containsKey(column.toLowerCase(Locale.ROOT)));
        }

        public String columnType(String column) {
            return column == null ? null : columnTypes.get(column.toLowerCase(Locale.ROOT));
        }
    }

    private final DatasetRepository datasets;
    private final DataSourceRepository dataSources;
    private final DatasetService datasetService;
    private final WorkspaceOwnership ownership;

    public OntologyDatasets(DatasetRepository datasets, DataSourceRepository dataSources, DatasetService datasetService,
                            WorkspaceOwnership ownership) {
        this.datasets = datasets;
        this.dataSources = dataSources;
        this.datasetService = datasetService;
        this.ownership = ownership;
    }

    /** The dataset a name means in the workspace (null = Global); a dataset of another workspace is not found. */
    @Transactional(readOnly = true)
    public Optional<DatasetRef> find(String datasetKey, Long workspaceId) {
        if (datasetKey == null || datasetKey.isBlank()) return Optional.empty();
        Dataset dataset = ownership.resolveName(OwnedKind.DATASET, datasetKey, workspaceId)
                .flatMap(datasets::findById).orElse(null);
        if (dataset == null) return Optional.empty();
        Map<String, String> types = new HashMap<>();
        for (DatasetColumn c : dataset.getColumns()) {
            types.put(c.getName().toLowerCase(Locale.ROOT), c.getDataType() == null ? "" : c.getDataType());
        }
        return Optional.of(new DatasetRef(dataset.getId(), dataset.getName(),
                dataset.getType() == Dataset.DatasetType.STATIC ? dataset.getTableName() : null,
                dataset.getQuery(), types));
    }

    /**
     * The name of the dataset on {@code table} of the data source usable in the workspace, created there with the
     * given columns when there is none. A new dataset has an empty access list until somebody grants groups access.
     */
    @Transactional
    public String ensure(String dataSourceName, String table, List<ObjectProperty> columns, Long workspaceId) {
        DataSource source = dataSources.findByName(dataSourceName)
                .orElseThrow(() -> new IllegalArgumentException("Data source '" + dataSourceName + "' not found."));
        if (!OntologyNames.isTable(table)) throw new IllegalArgumentException("Not a table name: " + table);
        Optional<Dataset> existing = datasets.findAll().stream()
                .filter(d -> d.getDataSource() != null && source.getId().equals(d.getDataSource().getId()))
                .filter(d -> d.getTableName() != null && d.getTableName().equalsIgnoreCase(table))
                .filter(d -> ownership.usableIn(OwnedKind.DATASET, String.valueOf(d.getId()),
                        new WorkspaceOwnership.Owner(d.getWorkspaceId()), workspaceId))
                .filter(d -> workspaceId != null || d.getWorkspaceId() == null)
                .findFirst();
        if (existing.isPresent()) return existing.get().getName();
        DatasetDTO dto = new DatasetDTO();
        dto.setName(freeName(OntologyNames.bareTable(table), workspaceId));
        dto.setWorkspaceId(workspaceId);
        dto.setGlobal(workspaceId == null);
        dto.setDescription("Created by the ontology for table " + table);
        dto.setType(Dataset.DatasetType.STATIC);
        dto.setDataSourceId(source.getId());
        dto.setTableName(table);
        List<DatasetColumnDTO> list = new ArrayList<>();
        for (ObjectProperty property : columns) {
            DatasetColumnDTO column = new DatasetColumnDTO();
            column.setName(property.column());
            column.setDisplayName(property.label());
            column.setDataType(property.dataType());
            column.setActive(true);
            list.add(column);
        }
        dto.setColumns(list);
        return datasetService.createDataset(dto).getName();
    }

    private String freeName(String base, Long workspaceId) {
        String name = base;
        for (int n = 2; ownership.nameTaken(OwnedKind.DATASET, name, workspaceId, null)
                || ownership.resolveName(OwnedKind.DATASET, name, workspaceId).isPresent(); n++) name = base + "_" + n;
        return name;
    }
}
