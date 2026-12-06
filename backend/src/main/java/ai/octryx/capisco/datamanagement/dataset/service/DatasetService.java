package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.dto.DatasetColumnDTO;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.OwnedListing;
import ai.octryx.capisco.workspace.ownership.OwnedObjectGuard;
import ai.octryx.capisco.workspace.ownership.ReferenceScanner;
import ai.octryx.capisco.datamanagement.dataset.dto.DatasetDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.DatasetMetricDTO;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetColumnRepository;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetMetricRepository;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class DatasetService {
    private final DatasetRepository datasetRepository;
    private final DatasetColumnRepository columnRepository;
    private final DatasetMetricRepository metricRepository;
    private final DataSourceRepository dataSourceRepository;
    private final DatabaseMetadataService metadataService;

    @Autowired
    public DatasetService(
            DatasetRepository datasetRepository,
            DatasetColumnRepository columnRepository,
            DatasetMetricRepository metricRepository,
            DataSourceRepository dataSourceRepository,
            DatabaseMetadataService metadataService) {
        this.datasetRepository = datasetRepository;
        this.columnRepository = columnRepository;
        this.metricRepository = metricRepository;
        this.dataSourceRepository = dataSourceRepository;
        this.metadataService = metadataService;
    }

    private DatasetAccessGuard accessGuard = DatasetAccessGuard.OPEN;

    /** The dataset access list; always set in the application, tests that build the service by hand keep OPEN. */
    @org.springframework.beans.factory.annotation.Autowired
    public void setAccessGuard(DatasetAccessGuard accessGuard) {
        this.accessGuard = accessGuard;
    }

    /** Workspace rules; absent only in tests that build the service by hand. */
    private OwnedObjectGuard ownedGuard;
    private OwnedListing listing;

    @Autowired(required = false)
    public void setOwnership(OwnedObjectGuard ownedGuard, OwnedListing listing) {
        this.ownedGuard = ownedGuard;
        this.listing = listing;
    }

    @Transactional(readOnly = true)
    public List<DatasetDTO> getAllDatasets() {
        return getAllDatasets(null);
    }

    /** Datasets one workspace may use (all for an administrator without a workspace), with their assignments. */
    @Transactional(readOnly = true)
    public List<DatasetDTO> getAllDatasets(Long workspaceId) {
        List<Dataset> readable = datasetRepository.findAll().stream()
                .filter(this::definitionReadable)
                .collect(Collectors.toList());
        if (listing == null) return readable.stream().map(DatasetDTO::new).collect(Collectors.toList());
        Map<String, List<Long>> assigned = listing.assignments(OwnedKind.DATASET);
        return listing.filter(OwnedKind.DATASET, readable, Dataset::getId, Dataset::getWorkspaceId, workspaceId).stream()
                .map(d -> {
                    DatasetDTO dto = new DatasetDTO(d);
                    dto.setAssignedWorkspaceIds(assigned.getOrDefault(String.valueOf(d.getId()), List.of()));
                    return dto;
                })
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public DatasetDTO getDatasetById(Long id) {
        Dataset dataset = datasetRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Dataset not found with id: " + id));
        if (!definitionReadable(dataset)) accessGuard.require(id, DatasetAccessGuard.Need.READ);
        return new DatasetDTO(dataset);
    }

    /** The access list decides who reads a dataset; its workspace's members also read its definition to build it. */
    private boolean definitionReadable(Dataset dataset) {
        return accessGuard.allowed(dataset.getId(), DatasetAccessGuard.Need.READ)
                || (ownedGuard != null && ownedGuard.buildsIn(dataset.getWorkspaceId()));
    }

    @Transactional
    public DatasetDTO createDataset(DatasetDTO dto) {
        Long owner = null;
        if (ownedGuard != null) {
            owner = ownedGuard.ownerForNew(OwnedKind.DATASET, dto.getName(), dto.getWorkspaceId(),
                    Boolean.TRUE.equals(dto.getGlobal()), sourceReferences(dto));
        } else if (datasetRepository.existsByName(dto.getName())) {
            throw new IllegalArgumentException("Dataset with name '" + dto.getName() + "' already exists.");
        }

        // Get the primary data source (for backward compatibility)
        DataSource dataSource = dataSourceRepository.findById(dto.getDataSourceId())
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + dto.getDataSourceId()));

        List<DataSource> additionalDataSources = additionalDataSources(dto);

        Dataset dataset = new Dataset();
        dataset.setWorkspaceId(owner);
        dataset.setName(dto.getName());
        dataset.setDescription(dto.getDescription());
        dataset.setType(dto.getType());
        dataset.setDataSource(dataSource);
        dataset.setDataSources(additionalDataSources);

        if (dto.getType() == Dataset.DatasetType.STATIC) {
            dataset.setTableName(dto.getTableName());
        } else {
            dataset.setQuery(dto.getQuery());
        }

        dataset = datasetRepository.save(dataset);

        if (dto.getColumns() != null && !dto.getColumns().isEmpty()) {
            List<DatasetColumn> columns = new ArrayList<>();
            int order = 10;

            for (DatasetColumnDTO columnDto : dto.getColumns()) {
                DatasetColumn column = new DatasetColumn();
                column.setDataset(dataset);
                applyColumn(column, columnDto, order);

                columns.add(column);
                order += 10;
            }

            columnRepository.saveAll(columns);
            dataset.setColumns(columns);
        }

        if (dto.getMetrics() != null && !dto.getMetrics().isEmpty()) {
            List<DatasetMetric> metrics = new ArrayList<>();
            int order = 10;

            for (DatasetMetricDTO metricDto : dto.getMetrics()) {
                DatasetMetric metric = new DatasetMetric();
                metric.setDataset(dataset);
                applyMetric(metric, metricDto, order);

                metrics.add(metric);
                order += 10;
            }

            metricRepository.saveAll(metrics);
            dataset.setMetrics(metrics);
        }

        return new DatasetDTO(dataset);
    }

    @Transactional
    public DatasetDTO updateDataset(Long id, DatasetDTO dto) {
        Dataset dataset = datasetRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Dataset not found with id: " + id));

        if (ownedGuard != null) {
            ownedGuard.checkUpdate(OwnedKind.DATASET, id, dataset.getWorkspaceId(), dto.getName(), sourceReferences(dto));
        } else if (!dataset.getName().equals(dto.getName()) && datasetRepository.existsByName(dto.getName())) {
            throw new IllegalArgumentException("Another dataset with name '" + dto.getName() + "' already exists.");
        }

        if (!dataset.getDataSource().getId().equals(dto.getDataSourceId())) {
            DataSource dataSource = dataSourceRepository.findById(dto.getDataSourceId())
                    .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + dto.getDataSourceId()));
            dataset.setDataSource(dataSource);
        }

        List<DataSource> additionalDataSources = additionalDataSources(dto);
        dataset.setDataSources(additionalDataSources);

        dataset.setName(dto.getName());
        dataset.setDescription(dto.getDescription());
        dataset.setType(dto.getType());

        if (dto.getType() == Dataset.DatasetType.STATIC) {
            dataset.setTableName(dto.getTableName());
            dataset.setQuery(null);
        } else {
            dataset.setQuery(dto.getQuery());
            dataset.setTableName(null);
        }

        Map<Long, DatasetColumn> existingColumnsMap = dataset.getColumns().stream()
                .collect(Collectors.toMap(DatasetColumn::getId, c -> c));

        List<DatasetColumn> updatedColumns = new ArrayList<>();
        int order = 10;

        if (dto.getColumns() != null) {
            for (DatasetColumnDTO columnDto : dto.getColumns()) {
                DatasetColumn column;

                if (columnDto.getId() != null && existingColumnsMap.containsKey(columnDto.getId())) {
                    column = existingColumnsMap.get(columnDto.getId());
                    existingColumnsMap.remove(columnDto.getId());
                } else {
                    column = new DatasetColumn();
                    column.setDataset(dataset);
                }

                applyColumn(column, columnDto, order);

                updatedColumns.add(column);
                order += 10;
            }
        }

        List<DatasetColumn> columnsToDelete = new ArrayList<>(existingColumnsMap.values());
        if (!columnsToDelete.isEmpty()) {
            columnRepository.deleteAll(columnsToDelete);
        }

        dataset.setColumns(updatedColumns);
        columnRepository.saveAll(updatedColumns);

        Map<Long, DatasetMetric> existingMetricsMap = dataset.getMetrics().stream()
                .collect(Collectors.toMap(DatasetMetric::getId, m -> m));

        List<DatasetMetric> updatedMetrics = new ArrayList<>();
        order = 10;

        if (dto.getMetrics() != null) {
            for (DatasetMetricDTO metricDto : dto.getMetrics()) {
                DatasetMetric metric;

                if (metricDto.getId() != null && existingMetricsMap.containsKey(metricDto.getId())) {
                    metric = existingMetricsMap.get(metricDto.getId());
                    existingMetricsMap.remove(metricDto.getId());
                } else {
                    metric = new DatasetMetric();
                    metric.setDataset(dataset);
                }

                applyMetric(metric, metricDto, order);

                updatedMetrics.add(metric);
                order += 10;
            }
        }

        List<DatasetMetric> metricsToDelete = new ArrayList<>(existingMetricsMap.values());
        if (!metricsToDelete.isEmpty()) {
            metricRepository.deleteAll(metricsToDelete);
        }

        dataset.setMetrics(updatedMetrics);
        metricRepository.saveAll(updatedMetrics);

        return new DatasetDTO(datasetRepository.save(dataset));
    }

    @Transactional
    public void deleteDataset(Long id) {
        Dataset dataset = datasetRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Dataset not found with id: " + id));
        if (ownedGuard != null) ownedGuard.checkDelete(OwnedKind.DATASET, id, dataset.getWorkspaceId(), dataset.getName());

        datasetRepository.deleteById(id);
    }

    @Transactional
    public List<DatasetColumnDTO> updateColumnStatus(Long datasetId, List<Long> columnIds, boolean active) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new EntityNotFoundException("Dataset not found with id: " + datasetId));

        List<DatasetColumn> columns = columnRepository.findAllByDatasetIdAndIdIn(datasetId, columnIds);

        for (DatasetColumn column : columns) {
            column.setActive(active);
        }

        columnRepository.saveAll(columns);

        return columns.stream()
                .map(DatasetColumnDTO::new)
                .collect(Collectors.toList());
    }

    @Transactional
    public DatasetMetricDTO createMetric(Long datasetId, DatasetMetricDTO metricDto) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new EntityNotFoundException("Dataset not found with id: " + datasetId));

        Integer maxOrder = metricRepository.findMaxDisplayOrderByDatasetId(datasetId)
                .orElse(0);

        DatasetMetric metric = new DatasetMetric();
        metric.setDataset(dataset);
        metric.setName(metricDto.getName());
        metric.setDisplayName(metricDto.getDisplayName() != null ? metricDto.getDisplayName() : metricDto.getName());
        metric.setDescription(metricDto.getDescription());
        metric.setType(metricDto.getType());
        metric.setSourceColumn(metricDto.getSourceColumn());
        metric.setExpression(metricDto.getExpression());
        metric.setFormat(metricDto.getFormat());
        metric.setDisplayOrder(maxOrder + 10);

        metric = metricRepository.save(metric);

        return new DatasetMetricDTO(metric);
    }

    /** The data sources besides the primary one. */
    private List<DataSource> additionalDataSources(DatasetDTO dto) {
        List<DataSource> additional = new ArrayList<>();
        if (dto.getDataSourceIds() != null && !dto.getDataSourceIds().isEmpty()) {
            for (Long dataSourceId : dto.getDataSourceIds()) {
                if (!dataSourceId.equals(dto.getDataSourceId())) {
                    additional.add(dataSourceRepository.findById(dataSourceId)
                            .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + dataSourceId)));
                }
            }
        }
        return additional;
    }

    private static void applyColumn(DatasetColumn column, DatasetColumnDTO columnDto, int order) {
        column.setName(columnDto.getName());
        column.setDisplayName(columnDto.getDisplayName() != null ? columnDto.getDisplayName() : columnDto.getName());
        column.setDescription(columnDto.getDescription());
        column.setDataType(columnDto.getDataType());
        column.setActive(columnDto.isActive());
        column.setDisplayOrder(order);
    }

    private static void applyMetric(DatasetMetric metric, DatasetMetricDTO metricDto, int order) {
        metric.setName(metricDto.getName());
        metric.setDisplayName(metricDto.getDisplayName() != null ? metricDto.getDisplayName() : metricDto.getName());
        metric.setDescription(metricDto.getDescription());
        metric.setType(metricDto.getType());
        metric.setSourceColumn(metricDto.getSourceColumn());
        metric.setExpression(metricDto.getExpression());
        metric.setFormat(metricDto.getFormat());
        metric.setDisplayOrder(order);
    }

    /** The data sources a dataset names, as references for the workspace check. */
    private static List<ReferenceScanner.Reference> sourceReferences(DatasetDTO dto) {
        java.util.Set<Long> ids = new java.util.LinkedHashSet<>();
        if (dto.getDataSourceId() != null) ids.add(dto.getDataSourceId());
        if (dto.getDataSourceIds() != null) ids.addAll(dto.getDataSourceIds());
        return ids.stream().filter(java.util.Objects::nonNull)
                .map(id -> new ReferenceScanner.Reference(OwnedKind.DATA_SOURCE, String.valueOf(id), false)).toList();
    }
}
