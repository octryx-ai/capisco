package ai.octryx.capisco.appbuilder.chart;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;

import java.util.Map;

/**
 * The builder's request body ({@code datasetId}, {@code chart}, {@code values}, {@code pageId}, {@code point},
 * {@code limit}) into a {@link ChartQueryService.PreviewRequest}. The web layer reads JSON with its own mapper
 * (Jackson 3), which cannot build the tree type the chart code works on; the body therefore arrives as a plain map
 * and the description becomes a tree here.
 */
final class PreviewBody {

    private static final ObjectMapper JSON = new ObjectMapper();

    private PreviewBody() {}

    @SuppressWarnings("unchecked")
    static ChartQueryService.PreviewRequest of(Map<String, Object> body) {
        if (body == null) throw new IllegalArgumentException("A chart description is required.");
        Object values = body.get("values");
        Object point = body.get("point");
        return new ChartQueryService.PreviewRequest(number(body.get("datasetId"), "datasetId"),
                body.get("chart") == null ? null : JSON.valueToTree(body.get("chart")),
                values instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of(),
                number(body.get("pageId"), "pageId"),
                point == null ? null : JSON.convertValue(point, ChartCompiler.Point.class),
                body.get("limit") == null ? null : Math.toIntExact(number(body.get("limit"), "limit")));
    }

    private static Long number(Object value, String name) {
        if (value == null || "".equals(value)) return null;
        if (value instanceof Number n) return n.longValue();
        String text = String.valueOf(value).trim();
        if (!text.matches("\\d{1,18}")) throw new IllegalArgumentException("'" + name + "' must be a number.");
        return Long.valueOf(text);
    }
}
