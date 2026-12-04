package ai.octryx.capisco.datamanagement.dataset.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.ArrayList;
import java.util.List;

public class QueryRequestDTO {

    @NotBlank(message = "Query cannot be empty")
    @Size(max = 50000, message = "Query length cannot exceed 50000 characters")
    private String query;

    private Integer limit = null; // No default limit - user controls this

    private Integer offset = 0; // Default offset

    /**
     * Values for the {@code ?} placeholders in the query, in order, sent as statement parameters
     * instead of SQL text.
     */
    @Size(max = 200, message = "Too many query parameters")
    private List<Object> params = new ArrayList<>();

    /**
     * Upper bound for this one statement, in milliseconds - set by a caller that has a budget, such
     * as the grid's total count: once the browser has given up on the number, the database should
     * stop computing it too.
     */
    private Integer timeoutMs = null;

    @jakarta.validation.constraints.Positive private Long pageId;
    @Size(max=80) private String queryName;
    @Size(max=100) private String componentId;
    public Long getPageId(){return pageId;}
    public void setPageId(Long value){pageId=value;}
    public String getQueryName(){return queryName;}
    public void setQueryName(String value){queryName=value;}
    public String getComponentId(){return componentId;}
    public void setComponentId(String value){componentId=value;}

    // Constructors
    public QueryRequestDTO() {}

    public Integer getTimeoutMs() {
        return timeoutMs;
    }

    public void setTimeoutMs(Integer timeoutMs) {
        this.timeoutMs = timeoutMs;
    }

    public QueryRequestDTO(String query) {
        this.query = query;
    }

    // Getters and setters
    public String getQuery() {
        return query;
    }
    
    public void setQuery(String query) {
        this.query = query;
    }
    
    public Integer getLimit() {
        return limit;
    }
    
    public void setLimit(Integer limit) {
        this.limit = limit;
    }
    
    public Integer getOffset() {
        return offset;
    }

    public void setOffset(Integer offset) {
        this.offset = offset;
    }

    public List<Object> getParams() {
        return params;
    }

    public void setParams(List<Object> params) {
        this.params = params != null ? params : new ArrayList<>();
    }
}
