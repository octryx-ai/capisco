package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.appbuilder.chart.ChartFixture;
import ai.octryx.capisco.appbuilder.chart.ChartMetricUsage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Where a dataset metric is used, before an admin deletes it: the chart queries of published pages that
 * name it on that dataset - not drafts, not other datasets, not SQL queries, not a metric of the same name elsewhere.
 */
class MetricUsageTest {

    private static final String CHARTS =
            "{'queries':["
                + "{'name':'cancellationsPerDay','kind':'chart','datasetId':'45','chart':{'metrics':[{'metric"
                        + "':'cancellations'},{'id':'n','column':'customer_hash','aggregate':'count'}]}},"
                + "{'name':'onlyOrders','kind':'chart','datasetId':45,'chart':{'metrics':[{'metric':'orders'}]}},"
                + "{'name':'otherDataset','kind':'chart','datasetId':46,'chart':{'metrics':[{'metric':'cancel"
                        + "lations'}]}},{'name':'sqlNamingIt','kind':'sql','datasetId':45,'sql':'SELECT"
                + " cancellations FROM x','chart':{'metrics':[{'metric':'cancellations'}]}},"
                + "{'name':'rate','kind':'chart','datasetId':45,'chart':{'metrics':[{'id':'r','metric':'cancellations','label':'Rate'}]}}]}";

    private final List<AppBuilderPage> pages = new ArrayList<>();
    private final Map<String, String> layouts = new java.util.HashMap<>();

    private void page(long id, String name, Integer active, String layout) {
        AppBuilderPage p = new AppBuilderPage();
        p.setId(id);
        p.setName(name);
        p.setSlug(name.toLowerCase().replace(' ', '-'));
        p.setActiveVersion(active);
        pages.add(p);
        if (active != null && layout != null)
            layouts.put(id + ":" + active, layout.replace('\'', '"'));
    }

    @SuppressWarnings("unchecked")
    private static <T> T repo(Class<T> type, java.util.function.BiFunction<String, Object[], Object> behaviour) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class[]{type}, (proxy, m, args) -> behaviour.apply(m.getName(), args));
    }

    private ChartMetricUsage usage() {
        AppBuilderPageRepository pageRepo = repo(AppBuilderPageRepository.class, (name, args) -> {
            if (name.equals("findAll")) return pages;
            throw new UnsupportedOperationException(name);
        });
        AppBuilderPageVersionRepository versionRepo =
                repo(
                        AppBuilderPageVersionRepository.class,
                        (name, args) -> {
                            if (!name.equals("findByPageIdAndVersion"))
                                throw new UnsupportedOperationException(name);
                            String layout = layouts.get(args[0] + ":" + args[1]);
                            if (layout == null) return null;
                            AppBuilderPageVersion v = new AppBuilderPageVersion();
                            v.setLayoutJson(layout);
                            return v;
                        });
        return new ChartMetricUsage(pageRepo, versionRepo);
    }

    @Test
    @DisplayName(
            "Published chart queries of the dataset naming the metric - drafts, other datasets and"
                + " SQL are not usages")
    void scansPublishedCharts() {
        page(20, "Sales wall", 3, CHARTS);
        page(21, "Draft only", null, CHARTS);
        page(22, "Broken layout", 1, "{not json");
        page(
                19,
                "Old page",
                2,
                "{'queries':[{'name':'q','kind':'chart','datasetId':45,'chart':{'metrics':[{'metric':'cancellations'}]}}]}");
        List<ChartMetricUsage.Usage> found = usage().usages(45L, "cancellations");
        assertEquals(List.of(new ChartMetricUsage.Usage(19L, "Old page", "old-page", "q"),
                new ChartMetricUsage.Usage(20L, "Sales wall", "sales-wall", "cancellationsPerDay"),
                new ChartMetricUsage.Usage(20L, "Sales wall", "sales-wall", "rate")), found);
        assertEquals(List.of(), usage().usages(45L, "cancel_rate"));
        assertEquals(1, usage().usages(46L, "cancellations").size());
    }

    @SuppressWarnings("unchecked")
    @Test
    @DisplayName(
            "GET …/metrics/{name}/usage: ADMIN, 404 for an unknown metric, the usages for a known"
                + " one")
    void endpoint() throws Exception {
        page(20, "Sales wall", 3, CHARTS);
        DatasetSemanticsService service =
                new DatasetSemanticsService(null) {
                    @Override
                    public DatasetSemantics semantics(Long id) {
                        if (id != 45L)
                            throw new jakarta.persistence.EntityNotFoundException(
                                    "Dataset " + id + " not found");
                        return ChartFixture.semantics(ChartFixture.CLICKHOUSE);
                    }
                };
        DatasetSemanticsController c = new DatasetSemanticsController(service);
        c.setUsage(usage());
        ResponseEntity<?> r = c.metricUsage(45L, "cancellations");
        assertEquals(200, r.getStatusCode().value());
        Map<String, Object> body = (Map<String, Object>) r.getBody();
        assertEquals("cancellations", body.get("metric"));
        assertEquals(true, body.get("scanned"));
        assertEquals(2, ((List<?>) body.get("usages")).size());
        assertEquals(404, c.metricUsage(45L, "nope").getStatusCode().value());
        assertEquals(404, c.metricUsage(99L, "cancellations").getStatusCode().value());
        assertEquals(
                "hasRole('ADMIN')",
                DatasetSemanticsController.class.getAnnotation(PreAuthorize.class).value(),
                "maintenance of metrics stays with administrators");
    }
}
