package ai.octryx.capisco.appbuilder.provider;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A pinned provider parameter (the PromQL of a metrics query) runs only as the PUBLISHED page holds it: a viewer
 * cannot send a query of their own, a layout value with a placeholder cannot be pinned, an editor may preview.
 */
class PageProviderPinnedParamsTest {

    static final String QUERY = "sum by (tenant) (rate(demo_requests_total[5m])) * 60";
    final ObjectMapper json = new ObjectMapper();
    final AppBuilderPage page = new AppBuilderPage();
    final AppBuilderPageVersion version = new AppBuilderPageVersion();
    boolean editor;
    final List<Map<String, String>> reads = new ArrayList<>();

    final AppBuilderPageAccessService access = new AppBuilderPageAccessService(null, null, null, null) {
        @Override public void require(Long id, Permission permission) { }
        @Override public boolean can(Long id, Permission permission) { return permission == Permission.EDIT && editor; }
    };

    final PageDataProvider provider = new PageDataProvider() {
        public String id() { return "connector.demo-metrics.range"; }
        public String label() { return "Range"; }
        public String description() { return ""; }
        public List<PageProviderContract.Column> columns() {
            return List.of(new PageProviderContract.Column("value", PageProviderContract.ColumnType.number, "Value"));
        }
        public List<PageProviderContract.Param> params() {
            return List.of(new PageProviderContract.Param("query", true, "Query", null, 4000),
                    new PageProviderContract.Param("range", false, "Range", List.of("24h", "7d"), 4));
        }
        public Optional<String> unavailableReason() { return Optional.empty(); }
        public Set<String> pinnedParams() { return Set.of("query"); }
        public PageProviderContract.Rows read(Map<String, String> params, int limit) {
            reads.add(params);
            return new PageProviderContract.Rows(List.of(Map.of("value", 1)), false, "test");
        }
    };

    final PageProviderService service = new PageProviderService(List.of(provider),
            PageProviderServiceTest.repo(AppBuilderPageRepository.class, m -> m.equals("findById") ? Optional.of(page) : null),
            PageProviderServiceTest.repo(AppBuilderPageVersionRepository.class, m -> m.equals("findByPageIdAndVersion") ? version : null),
            access, json);

    @BeforeEach
    void setup() throws Exception {
        page.setId(81L);
        page.setActiveVersion(3);
        layout(QUERY);
    }

    void layout(String query) throws Exception {
        version.setLayoutJson(json.writeValueAsString(Map.of("queries", List.of(Map.of("name", "rpm", "kind", "provider",
                "providerId", "connector.demo-metrics.range", "params", Map.of("query", query, "range", "${filter.range}"))))));
    }

    PageProviderContract.QueryRequest request(String query) {
        return new PageProviderContract.QueryRequest(81L, "rpm", Map.of("query", query, "range", "7d"), null);
    }

    @Test
    void thePublishedQueryRunsAndTheChosenRangeIsFree() {
        service.query(provider.id(), request("  " + QUERY.replace(" (", "  (") + " "));
        assertEquals(1, reads.size());
        assertEquals("7d", reads.getFirst().get("range"), "an unpinned parameter stays the viewer's choice");
    }

    @Test
    void aViewerCannotSendAnotherQuery() {
        assertThrows(AccessDeniedException.class, () -> service.query(provider.id(), request("up")));
        assertThrows(AccessDeniedException.class, () -> service.query(provider.id(), request(QUERY + " or vector(1)")));
        assertTrue(reads.isEmpty());
    }

    @Test
    void aPlaceholderInThePinnedValueIsRefused() throws Exception {
        layout("${filter.query}");
        assertThrows(AccessDeniedException.class, () -> service.query(provider.id(), request("${filter.query}")));
        assertThrows(AccessDeniedException.class, () -> service.query(provider.id(), request("up")));
        assertTrue(reads.isEmpty());
    }

    @Test
    void anEditorMayPreviewAnotherQuery() {
        editor = true;
        service.query(provider.id(), request("up"));
        assertEquals("up", reads.getFirst().get("query"));
    }
}
