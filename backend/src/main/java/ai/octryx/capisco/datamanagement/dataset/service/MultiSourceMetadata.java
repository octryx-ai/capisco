package ai.octryx.capisco.datamanagement.dataset.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/** Combines table and column metadata of several data sources; a failing source is logged and skipped. */
final class MultiSourceMetadata {

    private static final Logger logger = LoggerFactory.getLogger(DatabaseMetadataService.class);

    private MultiSourceMetadata() {
    }

    /** Tables that exist in ALL data sources, described by the first source that has them. */
    static List<Map<String, Object>> commonTables(List<Long> dataSourceIds,
                                                  Function<Long, List<Map<String, Object>>> tablesOf) {
        if (dataSourceIds == null || dataSourceIds.isEmpty()) {
            return new ArrayList<>();
        }
        if (dataSourceIds.size() == 1) {
            return tablesOf.apply(dataSourceIds.get(0));
        }
        logger.info("Getting common tables from {} data sources", dataSourceIds.size());

        Map<String, Integer> tableCountMap = new HashMap<>();
        Map<String, Map<String, Object>> tableInfoMap = new HashMap<>();
        for (Long dataSourceId : dataSourceIds) {
            try {
                for (Map<String, Object> table : tablesOf.apply(dataSourceId)) {
                    String tableName = (String) table.get("name");
                    if (tableName != null) {
                        tableCountMap.put(tableName, tableCountMap.getOrDefault(tableName, 0) + 1);
                        if (!tableInfoMap.containsKey(tableName)) {
                            tableInfoMap.put(tableName, new HashMap<>(table));
                        }
                    }
                }
            } catch (Exception e) {
                logger.error("Failed to get tables from datasource {}: {}", dataSourceId, e.getMessage());
            }
        }

        List<Map<String, Object>> commonTables = new ArrayList<>();
        for (Map.Entry<String, Integer> entry : tableCountMap.entrySet()) {
            if (entry.getValue() == dataSourceIds.size()) {
                Map<String, Object> tableInfo = tableInfoMap.get(entry.getKey());
                tableInfo.put("remarks", "Common table across " + dataSourceIds.size() + " datasources");
                commonTables.add(tableInfo);
            }
        }
        logger.info("Found {} common tables across {} datasources", commonTables.size(), dataSourceIds.size());
        return commonTables;
    }

    /** The union of all columns of a table; remarks name the sources and any type conflict. */
    static List<Map<String, Object>> mergedColumns(List<Long> dataSourceIds, String tableName,
                                                   Function<Long, List<Map<String, Object>>> columnsOf) {
        if (dataSourceIds == null || dataSourceIds.isEmpty()) {
            return new ArrayList<>();
        }
        if (dataSourceIds.size() == 1) {
            return columnsOf.apply(dataSourceIds.get(0));
        }
        logger.info("Getting merged columns for table '{}' from {} data sources", tableName, dataSourceIds.size());

        Map<String, Map<String, Object>> columnMap = new LinkedHashMap<>();
        for (Long dataSourceId : dataSourceIds) {
            try {
                for (Map<String, Object> column : columnsOf.apply(dataSourceId)) {
                    String columnName = (String) column.get("name");
                    if (columnName == null) {
                        continue;
                    }
                    if (!columnMap.containsKey(columnName)) {
                        Map<String, Object> columnInfo = new HashMap<>(column);
                        columnInfo.put("remarks", "Available in datasource " + dataSourceId);
                        columnMap.put(columnName, columnInfo);
                        continue;
                    }
                    Map<String, Object> existingColumn = columnMap.get(columnName);
                    String existingRemarks = (String) existingColumn.get("remarks");
                    existingColumn.put("remarks", existingRemarks + ", " + dataSourceId);
                    String existingType = (String) existingColumn.get("dataType");
                    String newType = (String) column.get("dataType");
                    if (!existingType.equals(newType)) {
                        logger.warn("Data type mismatch for column '{}': {} vs {}",
                                   columnName, existingType, newType);
                        existingColumn.put("remarks", existingColumn.get("remarks")
                                + " [TYPE CONFLICT: " + existingType + " vs " + newType + "]");
                    }
                }
            } catch (Exception e) {
                logger.error("Failed to get columns for table '{}' from datasource {}: {}",
                           tableName, dataSourceId, e.getMessage());
            }
        }

        List<Map<String, Object>> mergedColumns = new ArrayList<>(columnMap.values());
        logger.info("Found {} merged columns for table '{}' across {} datasources",
                   mergedColumns.size(), tableName, dataSourceIds.size());
        return mergedColumns;
    }
}
