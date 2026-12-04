package ai.octryx.capisco.privacy;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.mock.web.MockHttpServletRequest;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/** Payload answers (workflow results, cases, ...) and the page check's personal-data hints. */
class PrivacySurfacesTest {

    private final MaskingFixture f = new MaskingFixture()
            .decide("demo.observations", "customer_email", MaskType.EMAIL);

    private Object write(String path, Object body) {
        var advice = new PayloadMaskingAdvice(f.service, f.classifications, tools.jackson.databind.json.JsonMapper.builder().build());
        return advice.beforeBodyWrite(body, null, MediaType.APPLICATION_JSON, null,
                new ServletServerHttpRequest(new MockHttpServletRequest("POST", path)), null);
    }

    @Test
    @DisplayName("A workflow result is masked by key on the way out; other answers are not touched")
    void workflowPayload() {
        Map<String, Object> body = Map.of("success", true,
                "response", Map.of("rows", List.of(Map.of("customer_email", "john@example.com", "amount", 3))));
        String out = String.valueOf(write("/api/workflows/12/execute", body));
        assertFalse(out.contains("john@"), out);
        assertTrue(out.contains("j***@example.com #"), out);
        assertSame(body, write("/api/translations/en", body), "not a payload path");
        f.on = false;
        assertSame(body, write("/api/workflows/12/execute", body), "masking off");
    }

    @Test
    @DisplayName("Paths: workflow, approvals, actions - and not configuration")
    void paths() {
        assertTrue(PayloadMaskingAdvice.covers("/api/workflows/3/test"));
        assertTrue(PayloadMaskingAdvice.covers("/api/workflow/approvals/9"));
        assertTrue(PayloadMaskingAdvice.covers("/api/page-actions/x.run/execute"));
        assertFalse(PayloadMaskingAdvice.covers("/api/workflows/3"), "the workflow definition is configuration");
        assertFalse(PayloadMaskingAdvice.covers("/api/users"));
    }

    @Test
    @DisplayName("Page check: proposes undecided personal-looking columns, explains computed ones, lists declarations")
    void pageCheck() throws Exception {
        DataSource ds = new DataSource();
        ds.setId(7L);
        Dataset dataset = new Dataset();
        dataset.setDataSource(ds);
        var check = new PrivacyPageCheck(f.classifications,
                MaskingFixture.proxy(DatasetRepository.class, (m, a) -> m.equals("findById") ? Optional.of(dataset) : null),
                MaskingFixture.proxy(DataSourceRepository.class, (m, a) -> Optional.empty()));
        var layout = new ObjectMapper().readTree("{\"queries\":[{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":45,"
                + "\"sql\":\"SELECT customer_email, lower(customer_email) AS low, customer_mobile_phone, md5(customer_email) AS h,"
                + " amount FROM demo.observations\"}],"
                + "\"privacy\":{\"fields\":[{\"column\":\"h\",\"mask\":\"NONE\",\"reason\":\"a hash\"},"
                + "{\"column\":\"customer_email\",\"mask\":\"NONE\"}]}}");
        var hints = check.check(layout);
        var rules = hints.stream().map(h -> h.rule() + ":" + h.column()).toList();
        assertTrue(rules.contains("personalData.suggest:customer_mobile_phone"), rules.toString());
        assertTrue(rules.contains("personalData.computed:low"), rules.toString());
        assertFalse(rules.contains("personalData.computed:h"), "declared non-personal");
        assertTrue(rules.contains("personalData.declared:h"), rules.toString());
        assertTrue(rules.contains("personalData.declarationIgnored:customer_email"), rules.toString());
        assertFalse(rules.contains("personalData.suggest:amount"));
        assertFalse(rules.contains("personalData.suggest:customer_email"), "already decided at the source");
    }

    @Test
    @DisplayName("The catalogue proposes, it never decides - and it knows the names that only look personal")
    void catalogue() {
        assertEquals(MaskType.PAN, PiiSuggestions.suggest("card_number").type());
        assertEquals(MaskType.PHONE, PiiSuggestions.suggest("phone_number").type());
        assertEquals(MaskType.NAME, PiiSuggestions.suggest("customer_full_name").type());
        assertEquals(MaskType.IP, PiiSuggestions.suggest("client_ip").type());
        assertEquals(MaskType.ADDRESS, PiiSuggestions.suggest("billing_address_line1").type());
        assertEquals(MaskType.PARTIAL, PiiSuggestions.suggest("device_id").type());
        assertNull(PiiSuggestions.suggest("ip_country"));
        assertNull(PiiSuggestions.suggest("billing_address_country"));
        assertNull(PiiSuggestions.suggest("account_id"), "an organisation's account id, not a person");
        assertNull(PiiSuggestions.suggest("phone_count"));
        assertNull(PiiSuggestions.suggest("product_name"));
        assertEquals(MaskType.ACCOUNT, PiiSuggestions.suggest("iban").type());
        assertEquals(MaskType.ACCOUNT, PiiSuggestions.suggest("account_number").type());
        assertNull(PiiSuggestions.suggest("email_total"));
        assertNull(PiiSuggestions.suggest("customer_id_type"));
        assertNull(PiiSuggestions.suggest("phone_ratio"));
    }
}
