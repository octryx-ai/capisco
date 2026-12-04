package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.appbuilder.pagecheck.Finding;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService;
import ai.octryx.capisco.privacy.MaskingFixture;
import ai.octryx.capisco.privacy.PiiClassifications;
import ai.octryx.capisco.privacy.PrivacyPageCheck;
import ai.octryx.capisco.privacy.SqlLineage;
import jakarta.persistence.EntityNotFoundException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The page check on chart page queries: what the chart would be refused for at run time is an error, what deserves a
 * look is a hint, and the privacy check sees the compiled statements like a page's own SQL.
 */
class ChartPageCheckTest {

    private static final String LAYOUT = "{'containers':[],'queries':["
            + "{'name':'good','kind':'chart','datasetId':45,'chart':{'metrics':[{'metric':'cancellations'},"
            + "{'id':'phones','column':'customer_mobile_phone','aggregate':'count_distinct'}],'x':{'column':'order_ts','grain':'day'},"
            + "'filters':[{'column':'status','op':'=','param':'z','required':true}],'time':{'range':'last 7 days'}}},"
            + "{'name':'byCustomer','kind':'chart','datasetId':45,'chart':{'metrics':[{'aggregate':'count'}],'groupBy':['customer_hash']}},"
            + "{'name':'byPhone','kind':'chart','datasetId':45,'chart':{'metrics':[{'aggregate':'count'}],'groupBy':['customer_mobile_phone']}},"
            + "{'name':'typo','kind':'chart','datasetId':45,'chart':{'metrics':[{'aggregate':'sum','column':'amount_usd'}]}},"
            + "{'name':'gone','kind':'chart','datasetId':46,'chart':{'metrics':[{'aggregate':'count'}]}},"
            + "{'name':'noDataset','kind':'chart','chart':{'metrics':[{'aggregate':'count'}]}},"
            + "{'name':'sql','kind':'sql','datasetId':45,'sql':'SELECT 1'}]}";

    private static ChartPageCheck check() {
        DatasetSemanticsService semantics = new DatasetSemanticsService(null) {
            @Override
            public DatasetSemantics semantics(Long id) {
                if (id != 45L) throw new EntityNotFoundException("Dataset " + id);
                return ChartFixture.semantics(ChartFixture.CLICKHOUSE);
            }
        };
        ChartPageCheck c = new ChartPageCheck(semantics);
        c.setClock(Clock.fixed(ChartFixture.NOW, ZoneOffset.UTC));
        return c;
    }

    private static Finding one(List<Finding> all, String query, String rule) {
        List<Finding> f = all.stream().filter(x -> query.equals(x.queryName()) && rule.equals(x.rule())).toList();
        assertEquals(1, f.size(), query + " " + rule + " in " + all);
        return f.get(0);
    }

    @Test
    @DisplayName("Refused at run time = error: personal dimension, unknown field, missing dataset; a missing page value is not")
    void errors() {
        List<Finding> all = check().check(ChartFixture.tree(LAYOUT));
        assertEquals(Finding.ERROR, one(all, "byCustomer", "chart.personal").severity());
        Finding phone = one(all, "byPhone", "chart.personal");
        assertTrue(phone.message().contains("no privacy decision yet"), phone.message());
        assertTrue(one(all, "typo", "chart.invalid").message().contains("amount_usd"));
        assertEquals(Finding.ERROR, one(all, "gone", "chart.dataset").severity());
        assertEquals(Finding.ERROR, one(all, "noDataset", "chart.dataset").severity());
        assertTrue(all.stream().noneMatch(f -> "good".equals(f.queryName()) && f.severity().equals(Finding.ERROR)),
                "the required page value 'z' does not exist in a check - no error for it: " + all);
        assertTrue(all.stream().noneMatch(f -> "sql".equals(f.queryName())));
    }

    @Test
    @DisplayName("Hints: a time axis without zone, an undecided personal-looking field that is counted")
    void hints() {
        List<Finding> all = check().check(ChartFixture.tree(LAYOUT));
        assertEquals(Finding.HINT, one(all, "good", "chart.timeZone").severity());
        Finding undecided = one(all, "good", "chart.undecided");
        assertEquals("customer_mobile_phone", undecided.values().get("field"));
        assertEquals("PHONE", undecided.values().get("suggestion"));
    }

    @Test
    @DisplayName("The privacy page check reads the compiled chart statements: an undecided drill column gets the suggest hint")
    void privacyHints() {
        Dataset d = ChartFixture.dataset(ChartFixture.CLICKHOUSE);
        PiiClassifications decisions = new PiiClassifications(null, null) {
            @Override public List<SqlLineage.Classified> of(Collection<Long> ids) {
                return ids.contains(7L) ? ChartFixture.decisions() : List.of();
            }
        };
        PrivacyPageCheck privacy = new PrivacyPageCheck(decisions,
                MaskingFixture.proxy(DatasetRepository.class, (m, a) -> m.equals("findById") ? Optional.of(d) : null), null);
        ReflectionSetter.set(privacy, "setCompiled", List.class, List.of(check()));
        var hints = privacy.check(ChartFixture.tree("{'containers':[],'queries':[{'name':'q','kind':'chart','datasetId':45,"
                + "'chart':{'metrics':[{'aggregate':'count'}],'groupBy':['status'],"
                + "'drill':{'columns':['order_ts','store','customer_hash','customer_mobile_phone']}}}]}"));
        var suggest = hints.stream().filter(h -> h.rule().equals("personalData.suggest")).toList();
        assertEquals(1, suggest.size(), String.valueOf(hints));
        assertEquals("customer_mobile_phone", suggest.get(0).column());
        assertEquals("q (chart drill)", suggest.get(0).statement());
        assertTrue(hints.stream().noneMatch(h -> h.column() != null && h.column().startsWith("__")),
                "hints name the answer's columns, not the statement's: " + hints);
    }

    /** setCompiled is package-private in the privacy package (Spring wires it); the test reaches it like Spring does. */
    static final class ReflectionSetter {
        static void set(Object target, String method, Class<?> type, Object value) {
            try {
                var m = target.getClass().getDeclaredMethod(method, type);
                m.setAccessible(true);
                m.invoke(target, value);
            } catch (ReflectiveOperationException e) {
                throw new IllegalStateException(e);
            }
        }
    }
}
