package ai.octryx.capisco.appbuilder.provider;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.privacy.MaskType;
import ai.octryx.capisco.privacy.MaskingFixture;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/** A provider's answer with masking on: declared personal columns masked, undeclared keys too. */
class PageProviderMaskingTest {

    private static final String LAYOUT = "{\"queries\":[{\"name\":\"people\",\"kind\":\"provider\","
            + "\"providerId\":\"test.people\"}],\"privacy\":{\"fields\":[{\"column\":\"note\",\"mask\":\"FULL\","
            + "\"reason\":\"free text\"}]}}";

    private final MaskingFixture masking = new MaskingFixture();

    private final PageDataProvider provider = new PageDataProvider() {
        public String id() { return "test.people"; }
        public String label() { return "P"; }
        public String description() { return "e"; }
        public List<PageProviderContract.Column> columns() {
            return List.of(new PageProviderContract.Column("holder", PageProviderContract.ColumnType.string, "H"),
                    new PageProviderContract.Column("status", PageProviderContract.ColumnType.string, "S"),
                    new PageProviderContract.Column("note", PageProviderContract.ColumnType.string, "N"));
        }
        public List<PageProviderContract.Param> params() { return List.of(); }
        public Optional<String> unavailableReason() { return Optional.empty(); }
        public Map<String, MaskType> personalColumns() { return Map.of("holder", MaskType.NAME); }
        public PageProviderContract.Rows read(Map<String, String> params, int limit) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("holder", "Maria Muster");
            row.put("status", "open");
            row.put("note", "call +44 7700 123412");
            row.put("leaked", "maria@example.com");
            return new PageProviderContract.Rows(List.of(row), false, "test");
        }
    };

    private PageProviderService service() {
        AppBuilderPage page = new AppBuilderPage();
        page.setId(81L);
        page.setActiveVersion(1);
        AppBuilderPageVersion version = new AppBuilderPageVersion();
        version.setLayoutJson(LAYOUT);
        AppBuilderPageAccessService access = new AppBuilderPageAccessService(null, null, null, null) {
            @Override public void require(Long id, Permission permission) { }
            @Override public boolean can(Long id, Permission permission) { return false; }
        };
        var s = new PageProviderService(List.of(provider),
                MaskingFixture.proxy(AppBuilderPageRepository.class, (m, a) -> m.equals("findById") ? Optional.of(page) : null),
                MaskingFixture.proxy(AppBuilderPageVersionRepository.class, (m, a) -> m.equals("findByPageIdAndVersion") ? version : null),
                access, new ObjectMapper());
        s.setMasking(masking.service);
        return s;
    }

    @Test
    @DisplayName("Declared, page-declared and undeclared columns are masked; the rest stays")
    void masked() {
        masking.layout = LAYOUT;
        var result = service().query("test.people", new PageProviderContract.QueryRequest(81L, "people", Map.of(), 10));
        var row = result.getRows().get(0);
        assertTrue(String.valueOf(row.get("holder")).startsWith("M. M. #"));
        assertEquals("open", row.get("status"));
        assertTrue(String.valueOf(row.get("note")).startsWith("*** #"), "declared personal by the page");
        assertTrue(String.valueOf(row.get("leaked")).startsWith("*** #"), "an undeclared key is not passed on raw");
    }

    @Test
    @DisplayName("Masking off: the provider's answer as it is")
    void off() {
        masking.on = false;
        var row = service().query("test.people", new PageProviderContract.QueryRequest(81L, "people", Map.of(), 10))
                .getRows().get(0);
        assertEquals("Maria Muster", row.get("holder"));
    }
}
