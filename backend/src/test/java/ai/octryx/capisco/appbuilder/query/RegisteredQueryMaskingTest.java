package ai.octryx.capisco.appbuilder.query;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.privacy.MaskType;
import ai.octryx.capisco.privacy.MaskingFixture;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A page's registered statement with masking on: the database compares real values - also when the
 * page sends back a mask it was shown - and the answer leaves the server masked.
 */
class RegisteredQueryMaskingTest {

    private static final String SQL = "SELECT customer_email, amount FROM demo.observations "
            + "WHERE ('${row.mail}' = '' OR customer_email = '${row.mail}')";

    private final List<String> executed = new ArrayList<>();
    private final MaskingFixture masking = new MaskingFixture().decide("demo.observations", "customer_email", MaskType.EMAIL);

    private final DatasetQueryService queries = new DatasetQueryService(null, null, null, null, null, null, null, null,
            null, null) {
        @Override
        public QueryResultDTO executeQuery(Long id, QueryRequestDTO req) {
            executed.add(req.getQuery());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("customer_email", "john@example.com");
            row.put("amount", 42);
            return new QueryResultDTO(List.of("customer_email", "amount"), List.of(row), 1, 1, req.getQuery(), false);
        }
    };

    private RegisteredQueryService service() {
        AppBuilderPage page = new AppBuilderPage();
        page.setId(5L);
        page.setActiveVersion(1);
        AppBuilderPageVersion version = new AppBuilderPageVersion();
        version.setPageId(5L);
        version.setVersion(1);
        version.setLayoutJson("{\"queries\":[{\"name\":\"q\",\"kind\":\"sql\",\"datasetId\":45,\"sql\":"
                + com.fasterxml.jackson.databind.node.TextNode.valueOf(SQL) + "}],\"containers\":[]}");
        DataSource ds = new DataSource();
        ds.setId(7L);
        Dataset dataset = new Dataset();
        dataset.setId(45L);
        dataset.setDataSource(ds);
        AppBuilderPageAccessService access = new AppBuilderPageAccessService(null, null, null, null) {
            @Override public void require(Long id, Permission permission) { }
            @Override public String currentUsername() { return "analyst"; }
        };
        var s = new RegisteredQueryService(
                MaskingFixture.proxy(AppBuilderPageRepository.class, (m, a) -> m.equals("findById") ? Optional.of(page) : null),
                MaskingFixture.proxy(AppBuilderPageVersionRepository.class, (m, a) -> m.equals("findByPageIdAndVersion") ? version : null),
                access,
                MaskingFixture.proxy(DatasetRepository.class, (m, a) -> m.equals("findById") ? Optional.of(dataset) : null),
                queries, null, null);
        s.setMasking(masking.service);
        return s;
    }

    private Object run(RegisteredQueryService s, String mail) {
        return s.run(5L, new RegisteredQueryService.RunRequest(SQL, "q", null, 45L, Map.of("row.mail", mail), null, null,
                100, 0, null, null));
    }

    @Test
    @DisplayName("Masked answer; a mask sent back is compared as the real value")
    void filterBeforeMask() {
        RegisteredQueryService s = service();
        QueryResultDTO first = (QueryResultDTO) run(s, "");
        String shown = (String) first.getRows().get(0).get("customer_email");
        assertTrue(shown.startsWith("j***@example.com #"), shown);
        assertEquals(42, first.getRows().get(0).get("amount"));

        // the user clicks the masked value: the statement runs with the real address
        QueryResultDTO second = (QueryResultDTO) run(s, shown);
        assertTrue(executed.get(1).contains("customer_email = 'john@example.com'"), executed.get(1));
        assertFalse(executed.get(1).contains("#"), "the mask never reaches the database");
        assertEquals(shown, second.getRows().get(0).get("customer_email"));
    }

    @Test
    @DisplayName("Masking off: real values, nothing resolved or masked")
    void off() {
        masking.on = false;
        QueryResultDTO result = (QueryResultDTO) run(service(), "");
        assertEquals("john@example.com", result.getRows().get(0).get("customer_email"));
    }
}
