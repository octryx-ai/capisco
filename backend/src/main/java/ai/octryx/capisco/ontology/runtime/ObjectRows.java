package ai.octryx.capisco.ontology.runtime;

import java.util.List;
import java.util.Map;

/** Runs a runtime statement on a dataset, in the caller's name and under the dataset's access rules. */
public interface ObjectRows {

    List<Map<String, Object>> read(long datasetId, ObjectSql.Statement statement, int limit);
}
