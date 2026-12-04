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
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;

import java.lang.reflect.Proxy;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class PageProviderServiceTest {

    final ObjectMapper json = new ObjectMapper();
    final AppBuilderPage page = new AppBuilderPage();
    final AppBuilderPageVersion version = new AppBuilderPageVersion();
    boolean viewDenied, editor, revokeViewDuringRead, revokeDeclarationDuringRead;
    Optional<String> unavailable = Optional.empty();
    Map<String, String> seenParams;
    int reads;
    List<Map<String, Object>> data = List.of(Map.of("name", "a"), Map.of("name", "b"), Map.of("name", "c"));

    final AppBuilderPageAccessService access = new AppBuilderPageAccessService(null, null, null, null) {
        @Override public void require(Long id, Permission permission) {
            assertEquals(81L, id);
            if (viewDenied) throw new AccessDeniedException("denied");
        }
        @Override public boolean can(Long id, Permission permission) {
            return permission == Permission.EDIT && editor;
        }
    };

    final PageDataProvider provider = new PageDataProvider() {
        public String id() { return "test.rows"; }
        public String label() { return "Test rows"; }
        public String description() { return "e"; }
        public List<PageProviderContract.Column> columns() {
            return List.of(new PageProviderContract.Column("name", PageProviderContract.ColumnType.string, "Name"),
                    new PageProviderContract.Column("ok", PageProviderContract.ColumnType.bool, "OK"));
        }
        public List<PageProviderContract.Param> params() {
            return List.of(new PageProviderContract.Param("mode", true, "Mode", List.of("a", "b"), 10),
                    new PageProviderContract.Param("name", false, "Name", null, 5));
        }
        public Optional<String> unavailableReason() { return unavailable; }
        public PageProviderContract.Rows read(Map<String, String> params, int limit) {
            reads++;
            seenParams = params;
            if (revokeViewDuringRead) viewDenied = true;
            if (revokeDeclarationDuringRead) page.setActiveVersion(null);
            return new PageProviderContract.Rows(data, false, "test");
        }
    };

    final PageProviderService service = new PageProviderService(List.of(provider),
            repo(AppBuilderPageRepository.class, m -> m.equals("findById") ? Optional.of(page) : null),
            repo(AppBuilderPageVersionRepository.class, m -> m.equals("findByPageIdAndVersion") ? version : null),
            access, json);

    @SuppressWarnings("unchecked")
    static <T> T repo(Class<T> type, java.util.function.Function<String, Object> call) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class[]{type}, (p, m, a) -> call.apply(m.getName()));
    }

    @BeforeEach
    void setup() throws Exception {
        page.setId(81L);
        page.setActiveVersion(3);
        layout("models", "provider", "test.rows");
    }

    void layout(String name, String kind, String providerId) throws Exception {
        version.setLayoutJson(json.writeValueAsString(Map.of("queries",
                List.of(Map.of("name", name, "kind", kind, "providerId", providerId)))));
    }

    PageProviderContract.QueryRequest request(Map<String, Object> params, Integer limit) {
        return new PageProviderContract.QueryRequest(81L, "models", params, limit);
    }

    @Test
    void publishedDeclarationAnswersWithSqlShape() {
        var out = service.query("test.rows", request(Map.of("mode", "a"), null));
        assertEquals(List.of("name", "ok"), out.getColumns());
        assertEquals(3, out.getRows().size());
        assertEquals(3, out.getTotalRows());
        assertFalse(out.isHasMore());
        assertEquals("test", out.getQuery());
        assertEquals(Map.of("mode", "a"), seenParams);
    }

    @Test
    void limitTruncatesAndReportsMore() {
        var out = service.query("test.rows", request(Map.of("mode", "a"), 2));
        assertEquals(2, out.getRows().size());
        assertTrue(out.isHasMore());
    }

    @Test
    void viewerCannotReachProviderThePageDoesNotDeclare() throws Exception {
        layout("models", "sql", "test.rows");
        assertThrows(AccessDeniedException.class, () -> service.query("test.rows", request(Map.of("mode", "a"), null)));
        layout("other", "provider", "test.rows");
        assertThrows(AccessDeniedException.class, () -> service.query("test.rows", request(Map.of("mode", "a"), null)));
        assertEquals(0, reads);
    }

    @Test
    void draftIsNotAViewerSource() {
        page.setActiveVersion(null);
        assertThrows(AccessDeniedException.class, () -> service.query("test.rows", request(Map.of("mode", "a"), null)));
        assertEquals(0, reads);
    }

    @Test
    void editorMayPreviewBeforePublishing() {
        page.setActiveVersion(null);
        editor = true;
        assertEquals(3, service.query("test.rows", request(Map.of("mode", "b"), null)).getRows().size());
    }

    @Test
    void pageDeniedBeforeAnyRead() {
        viewDenied = true;
        assertThrows(AccessDeniedException.class, () -> service.query("test.rows", request(Map.of("mode", "a"), null)));
        assertEquals(0, reads);
    }
    @Test
    void viewRevokedDuringReadPreventsTheResponse() {
        revokeViewDuringRead = true;
        assertThrows(AccessDeniedException.class, () -> service.query("test.rows", request(Map.of("mode", "a"), null)));
        assertEquals(1, reads);
    }
    @Test
    void publicationRevokedDuringReadPreventsTheResponse() {
        revokeDeclarationDuringRead = true;
        assertThrows(AccessDeniedException.class, () -> service.query("test.rows", request(Map.of("mode", "a"), null)));
        assertEquals(1, reads);
    }

    @Test
    void unknownProviderIs404() {
        var e = assertThrows(PageProviderException.class, () -> service.query("nope", request(Map.of(), null)));
        assertEquals(HttpStatus.NOT_FOUND, e.status());
    }

    @Test
    void paramsAreDeclaredValidatedAndTrimmed() {
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(PageProviderException.class,
                () -> service.query("test.rows", request(Map.of("mode", "a", "sql", "x"), null))).status());
        assertThrows(PageProviderException.class, () -> service.query("test.rows", request(Map.of(), null)));
        assertThrows(PageProviderException.class, () -> service.query("test.rows", request(Map.of("mode", "c"), null)));
        assertThrows(PageProviderException.class, () -> service.query("test.rows", request(Map.of("mode", "a", "name", "toolong"), null)));
        assertThrows(PageProviderException.class, () -> service.query("test.rows", request(Map.of("mode", List.of("a")), null)));
        var params = new HashMap<String, Object>(Map.of("mode", " a "));
        params.put("name", "");
        service.query("test.rows", request(params, null));
        assertEquals(Map.of("mode", "a"), seenParams);
        assertEquals(0, assertThrows(PageProviderException.class,
                () -> service.query("test.rows", request(Map.of("mode", "a"), 5001))).status().value() - 400);
    }

    @Test
    void unavailableProviderIs503WithReasonAndNoRead() {
        unavailable = Optional.of("pageProvider.kserve.disabled");
        var e = assertThrows(PageProviderException.class, () -> service.query("test.rows", request(Map.of("mode", "a"), null)));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, e.status());
        assertEquals("pageProvider.kserve.disabled", e.key());
        assertEquals(0, reads);
    }

    @Test
    void catalogDescribesColumnsParamsAndAvailability() {
        var d = service.catalog().getFirst();
        assertEquals("test.rows", d.id());
        assertTrue(d.available());
        assertEquals("boolean", d.columns().get(1).type());
        assertEquals("enum", d.params().get(0).type());
        assertEquals(List.of("a", "b"), d.params().get(0).options());
        assertEquals("string", d.params().get(1).type());
        unavailable = Optional.of("x");
        assertFalse(service.catalog().getFirst().available());
    }

    @Test
    void duplicateProviderIdsFailAtStartup() {
        assertThrows(IllegalStateException.class, () -> new PageProviderService(List.of(provider, provider), null, null, access, json));
    }
}
