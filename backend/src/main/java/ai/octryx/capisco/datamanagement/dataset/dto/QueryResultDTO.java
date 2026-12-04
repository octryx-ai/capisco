package ai.octryx.capisco.datamanagement.dataset.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Map;

public class QueryResultDTO {

    /** Column name -> readable label (dataset field labels; set by the chart drill only, left out of the JSON otherwise). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Map<String, String> columnLabels;
    
    private List<String> columns;
    private List<Map<String, Object>> rows;
    private Integer totalRows;
    private Integer executionTimeMs;
    private String query;
    private boolean hasMore;
    
    // Constructors
    public QueryResultDTO() {}
    
    public QueryResultDTO(List<String> columns, List<Map<String, Object>> rows, 
                         Integer totalRows, Integer executionTimeMs, String query, boolean hasMore) {
        this.columns = columns;
        this.rows = rows;
        this.totalRows = totalRows;
        this.executionTimeMs = executionTimeMs;
        this.query = query;
        this.hasMore = hasMore;
    }
    
    // Getters and setters
    public Map<String, String> getColumnLabels() {
        return columnLabels;
    }

    public void setColumnLabels(Map<String, String> columnLabels) {
        this.columnLabels = columnLabels;
    }

    public List<String> getColumns() {
        return columns;
    }
    
    public void setColumns(List<String> columns) {
        this.columns = columns;
    }
    
    public List<Map<String, Object>> getRows() {
        return rows;
    }
    
    public void setRows(List<Map<String, Object>> rows) {
        this.rows = rows;
    }
    
    public Integer getTotalRows() {
        return totalRows;
    }
    
    public void setTotalRows(Integer totalRows) {
        this.totalRows = totalRows;
    }
    
    public Integer getExecutionTimeMs() {
        return executionTimeMs;
    }
    
    public void setExecutionTimeMs(Integer executionTimeMs) {
        this.executionTimeMs = executionTimeMs;
    }
    
    public String getQuery() {
        return query;
    }
    
    public void setQuery(String query) {
        this.query = query;
    }
    
    public boolean isHasMore() {
        return hasMore;
    }
    
    public void setHasMore(boolean hasMore) {
        this.hasMore = hasMore;
    }
}
