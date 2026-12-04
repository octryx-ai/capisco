package ai.octryx.capisco.privacy;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.reports.check.ReportCheckService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The report check: "no personal data" is the hard gate for PDF attachments and
 * fails closed; the tenant scope is reported.
 */
class ReportCheckPrivacyTest {

    private final MaskingFixture f = new MaskingFixture()
            .decide("demo.observations", "customer_email", MaskType.EMAIL)
            .decide("demo.observations", "customer_hash", MaskType.PARTIAL);

    /** Dataset 45 on source 7 (tenant column), dataset 46 on source 8 (nothing declared). */
    private ReportCheckService service() {
        DataSource scoped = new DataSource();
        scoped.setId(7L);
        scoped.setTenantColumn("tenant_id");
        DataSource undeclared = new DataSource();
        undeclared.setId(8L);
        Dataset d45 = new Dataset();
        d45.setDataSource(scoped);
        Dataset d46 = new Dataset();
        d46.setDataSource(undeclared);
        var privacy =
                new PrivacyPageCheck(
                        f.classifications,
                        MaskingFixture.proxy(
                                DatasetRepository.class,
                                (m, a) ->
                                        m.equals("findById")
                                                ? Optional.of(
                                                        Long.valueOf(46).equals(a[0]) ? d46 : d45)
                                                : null),
                        MaskingFixture.proxy(
                                DataSourceRepository.class, (m, a) -> Optional.empty()));
        return new ReportCheckService(privacy, new ReportCheckService.Sources() {
            @Override public List<DataSource> ofDataset(Long id) { return id == null ? List.of() : List.of(id == 46 ? undeclared : scoped); }
            @Override public DataSource byKey(String key) { return null; }
            @Override public boolean hasTableRules(Long id) { return false; }
        });
    }

    private Map<String, Object> check(String queries, String parameters) throws Exception {
        String layout =
                "{\"containers\":[{\"id\":\"c\",\"components\":[{\"id\":\"b1\",\"type\":\"button\",\"properties\":{}}]}],"
                    + "\"queries\":["
                        + queries
                        + "],\"settings\":{\"pageType\":\"report\",\"report\":{\"version\":1,\"parameters\":["
                        + parameters
                        + "]}}}";
        return service().check(812L, "draft", new ObjectMapper().readTree(layout));
    }

    private static final String TENANT = "{\"name\":\"tenant\",\"type\":\"tenant\"}";

    @Test
    @DisplayName(
            "Counts and amounts only: no personal data, tenant parameter used - an attachment would"
                + " be allowed")
    void clean() throws Exception {
        var r =
                check(
                        "{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":45,\"sql\":\"SELECT"
                            + " count(distinct customer_hash) AS customers, sum(amount) AS amount"
                            + " FROM demo.observations WHERE tenant_id = ${report.tenant}\"}",
                        TENANT);
        assertEquals("none", r.get("personalData"), r.toString());
        assertEquals(true, r.get("noPersonalData"));
        assertEquals("parameter", r.get("tenantScope"));
        assertEquals(true, r.get("attachmentAllowed"), r.toString());
        assertTrue(rules(r).contains("report.interactiveOnly"), "the button is pointed out");
    }

    @Test
    @DisplayName("A personal column - direct, computed or masked - closes the gate")
    void personal() throws Exception {
        var direct =
                check(
                        "{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":45,\"sql\":\"SELECT"
                            + " customer_email, amount FROM demo.observations\"}",
                        TENANT);
        assertEquals("present", direct.get("personalData"));
        assertEquals(false, direct.get("noPersonalData"));
        assertEquals(false, direct.get("attachmentAllowed"));
        assertEquals(
                List.of(Map.of("statement", "q", "column", "customer_email", "reason", "source")),
                direct.get("personalColumns"));
        assertTrue(rules(direct).contains("report.personalData"));

        var computed =
                check(
                        "{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":45,\"sql\":\"SELECT"
                            + " lower(customer_email) AS who FROM demo.observations\"}",
                        TENANT);
        assertEquals("present", computed.get("personalData"));
    }

    @Test
    @DisplayName(
            "Rows behind a chart point are never printed: drill columns do not close the gate, the"
                + " chart's own do")
    void chartDrillIsNotPrinted() throws Exception {
        var layout =
                new ObjectMapper()
                        .readTree(
                                "{\"containers\":[],\"settings\":{\"pageType\":\"report\",\"report\":{\"version\":1}}}");
        var drillOnly =
                check(
                        layout,
                        new PrivacyPageCheck.PersonalColumn(
                                "daily (chart drill)", "customer_account", "source"));
        assertEquals("none", drillOnly.get("personalData"), drillOnly.toString());
        assertEquals(true, drillOnly.get("attachmentAllowed"), drillOnly.toString());
        var chartToo =
                check(
                        layout,
                        new PrivacyPageCheck.PersonalColumn(
                                "daily (chart drill)", "customer_account", "source"),
                        new PrivacyPageCheck.PersonalColumn(
                                "daily (chart)", "customer_account", "source"));
        assertEquals("present", chartToo.get("personalData"));
    }

    private Map<String, Object> check(com.fasterxml.jackson.databind.JsonNode layout, PrivacyPageCheck.PersonalColumn... found) {
        var privacy = new PrivacyPageCheck(f.classifications, null, null) {
            @Override public List<PersonalColumn> personalColumns(com.fasterxml.jackson.databind.JsonNode l) { return List.of(found); }
            @Override public List<Hint> check(com.fasterxml.jackson.databind.JsonNode l) { return List.of(); }
        };
        return new ReportCheckService(privacy, new ReportCheckService.Sources() {
            @Override public List<DataSource> ofDataset(Long id) { return List.of(); }
            @Override public DataSource byKey(String key) { return null; }
            @Override public boolean hasTableRules(Long id) { return false; }
        }).check(1L, "draft", layout);
    }

    @Test
    @DisplayName(
            "Not decidable is not 'none': select *, or an undecided column that looks personal")
    void failClosed() throws Exception {
        var star =
                check(
                        "{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":45,\"sql\":\"SELECT * FROM"
                            + " demo.observations\"}",
                        TENANT);
        assertEquals("unknown", star.get("personalData"), star.toString());
        assertEquals(false, star.get("noPersonalData"));
        var suggested =
                check(
                        "{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":45,\"sql\":\"SELECT"
                            + " customer_mobile_phone FROM demo.observations\"}",
                        TENANT);
        assertEquals("unknown", suggested.get("personalData"));
        assertTrue(rules(suggested).contains("report.personalDataUnknown"));
    }

    @Test
    @DisplayName(
            "Tenant scope: no parameter = all visible tenants (hint); an undeclared source is an"
                + " error")
    void tenantScope() throws Exception {
        var noParam =
                check(
                        "{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":45,\"sql\":\"SELECT"
                            + " count(*) AS n FROM demo.observations\"}",
                        "");
        assertEquals("filtered", noParam.get("tenantScope"));
        assertEquals(true, noParam.get("tenantScoped"));
        assertTrue(rules(noParam).contains("report.tenantParameter"));

        var unused =
                check(
                        "{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":45,\"sql\":\"SELECT"
                            + " count(*) AS n FROM demo.observations\"}",
                        TENANT);
        assertTrue(rules(unused).contains("report.tenantParameterUnused"));

        var undeclared =
                check(
                        "{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":46,\"sql\":\"SELECT"
                            + " count(*) AS n FROM other.t\"}",
                        TENANT);
        assertEquals("unscoped", undeclared.get("tenantScope"));
        assertEquals(false, undeclared.get("attachmentAllowed"));
        assertTrue(rules(undeclared).contains("report.unscopedSource"));
    }

    @Test
    @DisplayName("Not a report, broken print settings and parameters are errors")
    void settings() throws Exception {
        var notReport =
                service().check(1L, "draft", new ObjectMapper().readTree("{\"containers\":[]}"));
        assertTrue(rules(notReport).contains("report.notReport"));
        var broken =
                service()
                        .check(
                                1L,
                                "draft",
                                new ObjectMapper()
                                        .readTree(
                                                "{\"containers\":[],\"settings\":{\"pageType\":\"report\","
                                                    + "\"report\":{\"paper\":{\"size\":\"A5\"},\"header\":{\"left\":[{\"type\":\"qr\"}]},\"parame"
                                                            + "ters\":[{\"name\":\"Bad"
                                                    + " Name\",\"type\":\"x\"}]}}}"));
        assertTrue(rules(broken).contains("report.settings"));
        assertTrue(rules(broken).contains("report.parameter"));
        assertEquals(false, broken.get("attachmentAllowed"));
    }

    @SuppressWarnings("unchecked")
    private static List<String> rules(Map<String, Object> result) {
        return ((List<Map<String, Object>>) result.get("findings"))
                .stream().map(m -> (String) m.get("rule")).toList();
    }
}
