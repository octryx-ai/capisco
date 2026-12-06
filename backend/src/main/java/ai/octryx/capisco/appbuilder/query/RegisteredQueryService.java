package ai.octryx.capisco.appbuilder.query;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

/**
 * Runs a statement registered in a page's published version, filled with escaped values and an optional {@link
 * WrapperGrammar} hull. It then takes the normal {@link DatasetQueryService} path.
 */
@Service
public class RegisteredQueryService {

    private static final ObjectMapper JSON = new ObjectMapper();

    /**
     * @param template the statement as the page holds it; it must occur in the published layout word for word, on
     *                 the dataset named here (the browser's tiles name their statement this way)
     * @param queryName / componentId only name the origin for the query monitor
     */
    public record RunRequest(String template, String queryName, String componentId, Long datasetId,
                             Map<String, Object> values, String wrapper, List<Object> params,
                             Integer limit, Integer offset, Integer timeoutMs, String dataSourceKey) { }

    private final AppBuilderPageRepository pages;
    private final AppBuilderPageVersionRepository versions;
    private final AppBuilderPageAccessService access;
    private final DatasetRepository datasets;
    private final DatasetQueryService queries;
    private final TranslationRepository translations;
    private final ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService dataSources;

    public RegisteredQueryService(AppBuilderPageRepository pages, AppBuilderPageVersionRepository versions,
                                  AppBuilderPageAccessService access, DatasetRepository datasets,
                                  DatasetQueryService queries, TranslationRepository translations,
                                  ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService dataSources) {
        this.dataSources = dataSources;
        this.pages = pages;
        this.versions = versions;
        this.access = access;
        this.datasets = datasets;
        this.queries = queries;
        this.translations = translations;
    }

    private ai.octryx.capisco.stage.StageService stageService;

    private ai.octryx.capisco.tenant.TenantContextService tenants;
    private ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository dataSourceRepository;

    /** Optional so that plain unit tests can build the service; in the application both are always there. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setTenantScope(ai.octryx.capisco.tenant.TenantContextService tenants,
                        ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository sources) {
        this.tenants = tenants;
        this.dataSourceRepository = sources;
    }

    /**
     * External sources cannot take the tenant condition, so tenant-scoped callers may only read tenant-free sources.
     * Fails closed when the scope services are missing.
     */
    private ai.octryx.capisco.datamanagement.datasource.model.DataSource requireExternalReadable(String key) {
        var source = dataSourceRepository == null ? null
                : dataSourceRepository.findFirstByExternalDatabaseName(key).orElse(null);
        if (source == null) {
            throw new EntityNotFoundException("No external data source with the key '" + key + "'.");
        }
        if (tenants != null && !tenants.restrictedCaller()) return source;
        if (!ai.octryx.capisco.tenant.TenantFilterService.isTenantFree(source)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "The external source '" + key + "' cannot be limited to your tenants.");
        }
        return source;
    }

    /** Optional so that plain unit tests can build the service; in the application it is always there. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setStageService(ai.octryx.capisco.stage.StageService stageService) {
        this.stageService = stageService;
    }

    private ai.octryx.capisco.privacy.PersonalDataMasking masking;

    /** Optional so that plain unit tests can build the service; in the application it is always there. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setMasking(ai.octryx.capisco.privacy.PersonalDataMasking masking) {
        this.masking = masking;
    }

    public Object run(Long pageId, RunRequest given) {
        access.require(pageId, Permission.VIEW);
        JsonNode layout = published(pageId);
        // A masked value the page sends back (a click on a masked value, a value-list filter) stands for the
        // value it was made from - the statement compares real values, only the answer is masked.
        RunRequest r = masking == null ? given : new RunRequest(given.template(), given.queryName(), given.componentId(),
                given.datasetId(), masking.resolveValues(given.values()), given.wrapper(),
                masking.resolveParams(given.params()), given.limit(), given.offset(), given.timeoutMs(),
                given.dataSourceKey());
        // the page's VIEW permission stands in for a dataset without an access list of its own
        Object answer = ai.octryx.capisco.datamanagement.dataset.service.DatasetAccessGuard.forPublishedPage(
                () -> execute(pageId, layout, r));
        return masked(answer, layout, r);
    }

    /**
     * The answer as the user may see it: with masking on, the result columns that carry a masked source column (or
     * that the page declares personal) are masked here, before anything leaves the server.
     */
    private Object masked(Object answer, JsonNode layout, RunRequest r) {
        if (masking == null || !masking.active()) {
            return answer;
        }
        RegisteredStatements.Statement st = RegisteredStatements.statement(layout, r.template(), r.datasetId(), r.dataSourceKey());
        var page = ai.octryx.capisco.privacy.PageDeclarations.of(layout);
        java.util.List<Long> sources = new java.util.ArrayList<>();
        if (st.dataSourceKey() != null) {
            if (dataSourceRepository != null) {
                dataSourceRepository.findFirstByExternalDatabaseName(st.dataSourceKey()).ifPresent(d -> sources.add(d.getId()));
            }
        } else {
            datasets.findById(st.datasetId()).ifPresent(d -> d.getAllDataSources().forEach(x -> sources.add(x.getId())));
        }
        // placeholders read as NULL: their values are literals, never columns
        String sql = st.sql().replaceAll("\\{\\{[^}]+}}|\\$\\{[^}]+}|\\$tabParam\\b", "NULL");
        if (r.wrapper() != null && !r.wrapper().isBlank()) {
            sql = r.wrapper().replace(WrapperGrammar.BASE, sql);
        }
        var masks = st.graph() != null ? masking.forNames(sources, page) : masking.forSql(sql, sources, page);
        if (answer instanceof QueryResultDTO result) {
            return masking.mask(result, masks);
        }
        if (answer instanceof Map<?, ?> map && map.get("data") instanceof List<?> rows) {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> typed = (List<Map<String, Object>>) rows;
            Map<String, Object> out = new java.util.LinkedHashMap<>();
            map.forEach((k, v) -> out.put(String.valueOf(k), v));
            out.put("data", masking.maskRows(typed, masks));
            return out;
        }
        // an answer of unknown shape is not handed out raw while masking is on
        throw new IllegalStateException("This answer cannot be masked.");
    }

    private Object execute(Long pageId, JsonNode layout, RunRequest r) {
        RegisteredStatements.Statement st = RegisteredStatements.statement(layout, r.template(), r.datasetId(), r.dataSourceKey());
        String language = language(r.values());
        var types = RegisteredStatements.paramTypes(layout);
        String sql;
        ai.octryx.capisco.datamanagement.datasource.model.DataSource external = null;
        if (st.dataSourceKey() != null) {
            // an external source: filled in the dialect of its engine, checked and run like a dataset read below
            external = requireExternalReadable(st.dataSourceKey());
            sql = SqlTemplateFiller.fill(st.sql(), r.values(),
                    SqlTemplateFiller.Dialect.of(external.getDriverClass(), external.getConnectionUrl()),
                    name -> serverValue(name, language), types);
        } else if (st.graph() != null) {
            // Cypher: no quote, backslash or $ in a value - none of them can be written safely into the $$ block
            for (Object v : r.values() == null ? List.of() : r.values().values()) {
                if (v instanceof String text && (text.indexOf('\'') >= 0 || text.indexOf('\\') >= 0 || text.indexOf('$') >= 0)) {
                    throw new IllegalArgumentException("A value of a Cypher query may not contain ', \\ or $.");
                }
            }
            sql = RegisteredStatements.cypher(SqlTemplateFiller.fill(st.sql(), r.values(), SqlTemplateFiller.Dialect.BACKSLASH,
                    name -> serverValue(name, language), types), st.graph(), st.columns());
        } else {
            Dataset dataset = datasets.findById(st.datasetId())
                    .orElseThrow(() -> new EntityNotFoundException("Dataset " + st.datasetId() + " not found"));
            SqlTemplateFiller.Dialect dialect = SqlTemplateFiller.Dialect.ofDriver(
                    dataset.getDataSource() != null ? dataset.getDataSource().getDriverClass() : null);
            sql = SqlTemplateFiller.fill(st.sql(), r.values(), dialect, name -> serverValue(name, language), types);
        }
        if (r.wrapper() != null && !r.wrapper().isBlank()) {
            WrapperGrammar.validate(r.wrapper());
            sql = r.wrapper().replace(WrapperGrammar.BASE, sql);
        } else if (r.params() != null && !r.params().isEmpty()) {
            throw new IllegalArgumentException("Parameters belong to a table filter.");
        }
        for (Object p : r.params() == null ? List.of() : r.params()) {
            if (p != null && !(p instanceof String || p instanceof Number || p instanceof Boolean)) {
                throw new IllegalArgumentException("A filter value must be text, a number or a boolean.");
            }
        }
        if (external != null) {
            if (r.params() != null && !r.params().isEmpty()) {
                throw new IllegalArgumentException("An external source takes no filter parameters.");
            }
            return readExternal(external, sql, r, st.dataSourceKey());
        }
        QueryRequestDTO q = new QueryRequestDTO();
        q.setQuery(sql);
        q.setLimit(r.limit());
        q.setOffset(r.offset() != null ? r.offset() : 0);
        if (r.params() != null) {
            q.setParams(r.params());
        }
        q.setTimeoutMs(r.timeoutMs());
        q.setPageId(pageId);
        q.setQueryName(r.queryName());
        q.setComponentId(r.componentId());
        return queries.executeQuery(st.datasetId(), q);
    }

    /** One read on an external source: the dataset barrier, a capped row count and a read-only connection. */
    private Map<String, Object> readExternal(ai.octryx.capisco.datamanagement.datasource.model.DataSource source,
                                             String sql, RunRequest r, String key) {
        boolean backslash = ai.octryx.capisco.datamanagement.dataset.service.SqlLexer.backslashDialect(
                source.getDriverClass(), source.getConnectionUrl());
        if (queries.validateQuery(sql, backslash) != DatasetQueryService.StatementKind.READ) {
            throw new IllegalArgumentException("A page statement on an external source must be a SELECT.");
        }
        String limited = queries.limited(sql, r.limit(), r.offset() != null ? r.offset() : 0);
        List<Map<String, Object>> rows = dataSources.read(source, limited);
        return Map.of("success", true, "data", rows, "rowCount", rows.size(), "datasourceKey", key);
    }

    /** The published layout - a draft is never run in a user's name. Also read by the chart queries (ChartQueryService). */
    public JsonNode published(Long pageId) {
        AppBuilderPage page = pages.findById(pageId).orElseThrow(() -> new EntityNotFoundException("Page " + pageId + " not found"));
        AppBuilderPageVersion v = page.getActiveVersion() != null ? versions.findByPageIdAndVersion(pageId, page.getActiveVersion()) : null;
        if (v == null || v.getLayoutJson() == null) {
            throw new EntityNotFoundException("Page " + pageId + " is not published");
        }
        if (stageService != null && !stageService.allows(page.getStages())) {
            throw new ai.octryx.capisco.stage.NotOnThisStageException("Page " + pageId);
        }
        try {
            // what is marked for other stages is no registered statement here
            JsonNode layout = JSON.readTree(v.getLayoutJson());
            return stageService == null ? layout : ai.octryx.capisco.stage.LayoutStages.strip(layout, stageService::allows);
        } catch (Exception e) {
            throw new IllegalStateException("The published layout of page " + pageId + " cannot be read", e);
        }
    }

    private static String language(Map<String, Object> values) {
        Object v = values == null ? null : values.get("user.language");
        String text = v == null ? "" : String.valueOf(v);
        return text.matches("[a-z]{2,3}(-[A-Za-z]{2})?") ? text : "en";
    }

    /**
     * What the server decides itself: who is signed in, and the text of a translation key. Everything else the
     * browser names; it ends up as an escaped literal and the tenant/user filter of the data source still applies.
     */
    String serverValue(String name, String language) {
        if (name.equals("user.username")) {
            String user = access.currentUsername();
            return user != null ? user : "";
        }
        if (name.equals("user.roles")) {
            return String.join(",", access.currentRoles());
        }
        if (name.startsWith("t:")) {
            String key = name.substring(2).trim();
            return translations.findByLanguageCodeAndNamespaceAndTranslationKey(language, "translation", key)
                    .or(() -> translations.findByLanguageCodeAndNamespaceAndTranslationKey("en", "translation", key))
                    .map(TranslationEntry::getTranslationValue).orElse(key);
        }
        return null;
    }
}
