package ai.octryx.capisco.appbuilder.chart;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Where a dataset metric is used: the chart queries of the PUBLISHED pages whose {@code chart.metrics[].metric} names
 * it, shown before the metric is deleted. Drafts are not scanned, and a layout that cannot be read is skipped and
 * logged.
 */
@Service
public class ChartMetricUsage {

    private static final Logger log = LoggerFactory.getLogger(ChartMetricUsage.class);
    private static final ObjectMapper JSON = new ObjectMapper();

    private final AppBuilderPageRepository pages;
    private final AppBuilderPageVersionRepository versions;

    public ChartMetricUsage(AppBuilderPageRepository pages, AppBuilderPageVersionRepository versions) {
        this.pages = pages;
        this.versions = versions;
    }

    /** One chart query of a published page that names the metric. */
    public record Usage(Long pageId, String pageName, String slug, String query) {
    }

    public List<Usage> usages(Long datasetId, String metric) {
        List<Usage> out = new ArrayList<>();
        for (AppBuilderPage page : pages.findAll()) {
            if (page.getActiveVersion() == null) continue;
            AppBuilderPageVersion v = versions.findByPageIdAndVersion(page.getId(), page.getActiveVersion());
            if (v == null || v.getLayoutJson() == null) continue;
            JsonNode layout;
            try {
                layout = JSON.readTree(v.getLayoutJson());
            } catch (Exception e) {
                log.warn("Metric usage: the published layout of page {} cannot be read - skipped", page.getId());
                continue;
            }
            for (String query : queries(layout, datasetId, metric)) {
                out.add(new Usage(page.getId(), page.getName(), page.getSlug(), query));
            }
        }
        out.sort(Comparator.comparing(Usage::pageId).thenComparing(Usage::query));
        return out;
    }

    /** The names of the chart queries of one layout that read {@code metric} of dataset {@code datasetId}. */
    static List<String> queries(JsonNode layout, Long datasetId, String metric) {
        List<String> out = new ArrayList<>();
        if (layout == null || datasetId == null || metric == null) return out;
        for (JsonNode q : layout.path("queries")) {
            if (!"chart".equals(q.path("kind").asText()) || !String.valueOf(datasetId).equals(q.path("datasetId").asText("").trim())) {
                continue;
            }
            for (JsonNode m : q.path("chart").path("metrics")) {
                if (metric.equals(m.path("metric").asText(null))) {
                    out.add(q.path("name").asText(""));
                    break;
                }
            }
        }
        return out;
    }
}
