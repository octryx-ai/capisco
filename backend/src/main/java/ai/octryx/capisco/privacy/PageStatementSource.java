package ai.octryx.capisco.privacy;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.List;
import java.util.Map;

/**
 * Statements of a layout that are not written as SQL in it - a chart page query is a description
 * the server compiles. The privacy page check reads them like the page's own SQL, so a chart gets
 * the same hints.
 */
public interface PageStatementSource {

    /**
     * @param label  how the page check names the statement ("chartCancellations (chart)")
     * @param sql    the statement as it runs (placeholders resolved)
     * @param names  statement column -> the column name the page sees (the chart's __x, __g1 ... -> customer ...)
     */
    record Statement(String label, String sql, Long datasetId, Map<String, String> names) {
    }

    List<Statement> statements(JsonNode layout);
}
