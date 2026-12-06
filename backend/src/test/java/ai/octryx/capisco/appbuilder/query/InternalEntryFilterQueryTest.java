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
import ai.octryx.capisco.privacy.MaskingFixture;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The conversation widget's page query is the security boundary for internal entries: it filters with the roles
 * the server knows, and a browser that names other roles changes nothing.
 */
class InternalEntryFilterQueryTest {

    private static final String SQL = "SELECT id, body FROM entries WHERE record_id = '${param.record_id}' "
            + "AND (visibility = 'public' OR (',' || '${user.roles}' || ',') LIKE '%,AGENT,%')";

    private final List<String> executed = new ArrayList<>();

    private final DatasetQueryService queries = new DatasetQueryService(null, null, null, null, null, null, null, null,
            null, null) {
        @Override
        public QueryResultDTO executeQuery(Long id, QueryRequestDTO req) {
            executed.add(req.getQuery());
            return new QueryResultDTO(List.of("id", "body"), List.of(), 0, 0, req.getQuery(), false);
        }
    };

    private RegisteredQueryService service(Set<String> roles) {
        AppBuilderPage page = new AppBuilderPage();
        page.setId(9L);
        page.setActiveVersion(1);
        AppBuilderPageVersion version = new AppBuilderPageVersion();
        version.setPageId(9L);
        version.setVersion(1);
        version.setLayoutJson("{\"queries\":[{\"name\":\"entries\",\"kind\":\"sql\",\"datasetId\":45,\"sql\":"
                + com.fasterxml.jackson.databind.node.TextNode.valueOf(SQL) + "}],\"containers\":[]}");
        DataSource source = new DataSource();
        source.setId(7L);
        Dataset dataset = new Dataset();
        dataset.setId(45L);
        dataset.setDataSource(source);
        AppBuilderPageAccessService access = new AppBuilderPageAccessService(null, null, null, null) {
            @Override public void require(Long id, Permission permission) { }
            @Override public String currentUsername() { return "requester"; }
            @Override public Set<String> currentRoles() { return roles; }
        };
        return new RegisteredQueryService(
                MaskingFixture.proxy(AppBuilderPageRepository.class, (m, a) -> m.equals("findById") ? Optional.of(page) : null),
                MaskingFixture.proxy(AppBuilderPageVersionRepository.class, (m, a) -> m.equals("findByPageIdAndVersion") ? version : null),
                access,
                MaskingFixture.proxy(DatasetRepository.class, (m, a) -> m.equals("findById") ? Optional.of(dataset) : null),
                queries, null, null);
    }

    private void run(RegisteredQueryService s, Map<String, Object> browserValues) {
        s.run(9L, new RegisteredQueryService.RunRequest(SQL, "entries", "conversation", 45L, browserValues, null, null,
                100, 0, null, null));
    }

    @Test
    @DisplayName("A requester who claims an agent role in the browser still gets the server's roles in the filter")
    void browserCannotWidenTheInternalFilter() {
        run(service(Set.of("USER")), Map.of("param.record_id", "4711", "user.roles", "AGENT"));
        String sql = executed.get(0);
        assertTrue(sql.contains("record_id = '4711'"), sql);
        assertTrue(sql.contains("(',' || 'USER' || ',')"), sql);
        assertFalse(sql.contains("'AGENT' ||"), sql);
    }

    @Test
    @DisplayName("An agent's roles reach the filter as one escaped literal")
    void agentRolesAreOneLiteral() {
        run(service(Set.of("AGENT")), Map.of("param.record_id", "4711' OR '1'='1"));
        String sql = executed.get(0);
        assertTrue(sql.contains("(',' || 'AGENT' || ',')"), sql);
        assertEquals(1, executed.size());
        assertFalse(sql.contains("'4711' OR '1'='1'"), sql);
    }
}
