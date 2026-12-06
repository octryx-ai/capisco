package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * The production path: the same dataset query service a page uses, so the dataset's access list, the group row
 * filters and the tenant condition apply to every statement exactly as they do there.
 */
@Component
public class DatasetObjectRows implements ObjectRows {

    private final DatasetQueryService queries;

    public DatasetObjectRows(DatasetQueryService queries) {
        this.queries = queries;
    }

    @Override
    public List<Map<String, Object>> read(long datasetId, ObjectSql.Statement statement, int limit) {
        QueryRequestDTO request = new QueryRequestDTO();
        request.setQuery(statement.sql());
        request.setParams(new ArrayList<>(statement.parameters()));
        request.setLimit(limit);
        return queries.executeQuery(datasetId, request).getRows();
    }
}
