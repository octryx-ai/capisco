package ai.octryx.capisco.appbuilder.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.i18n.LabelTexts;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Catalogue and execution of {@link PageDataProvider}s for Builder pages: whoever may VIEW the page reads the providers
 * its PUBLISHED configuration declares. A page editor may also try a provider before publishing, which adds no reach
 * since it could be put into the draft anyway.
 */
@Service
public class PageProviderService {

    static final int DEFAULT_LIMIT = 1000;
    static final int MAX_LIMIT = 5000;

    private final Map<String, PageDataProvider> providers;
    private final AppBuilderPageRepository pages;
    private final AppBuilderPageVersionRepository versions;
    private final AppBuilderPageAccessService access;
    private final ObjectMapper json;

    public PageProviderService(List<PageDataProvider> providers, AppBuilderPageRepository pages,
                               AppBuilderPageVersionRepository versions, AppBuilderPageAccessService access,
                               ObjectMapper json) {
        this.providers = providers.stream().collect(Collectors.toMap(PageDataProvider::id, Function.identity(),
                (a, b) -> { throw new IllegalStateException("Duplicate page provider id " + a.id()); },
                TreeMap::new));
        this.pages = pages;
        this.versions = versions;
        this.access = access;
        this.json = json;
    }

    private List<PageDataProviderSource> sources = List.of();
    private LabelTexts texts = LabelTexts.AS_WRITTEN;

    /** Labels are English text or i18n keys; this shows them in the reader's language. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setLabelTexts(LabelTexts texts) {
        this.texts = texts == null ? LabelTexts.AS_WRITTEN : texts;
    }

    /**
     * Configured providers (connector operations). Asked live, so a connector registered in
     * the platform appears without a restart; a coded provider always wins over a configured
     * one with the same id.
     */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setSources(List<PageDataProviderSource> sources) {
        this.sources = List.copyOf(sources);
    }

    private Collection<PageDataProvider> all() {
        if (sources.isEmpty()) return providers.values();
        var out = new TreeMap<String, PageDataProvider>();
        for (var source : sources) for (var p : source.providers()) out.putIfAbsent(p.id(), p);
        out.putAll(providers);
        return out.values();
    }

    private PageDataProvider find(String id) {
        var coded = providers.get(id);
        if (coded != null || id == null) return coded;
        for (var source : sources) {
            var p = source.provider(id);
            if (p.isPresent()) return p.get();
        }
        return null;
    }

    public List<PageProviderContract.Descriptor> catalog() {
        String language = LabelTexts.language();
        var out = new ArrayList<PageProviderContract.Descriptor>();
        for (var p : all()) {
            var reason = p.unavailableReason();
            out.add(new PageProviderContract.Descriptor(p.id(), texts.resolve(p.label(), language),
                    texts.resolve(p.description(), language), reason.isEmpty(), reason.orElse(null),
                    p.columns().stream().map(c -> new PageProviderContract.ColumnView(c.name(), wireType(c.type()),
                            texts.resolve(c.label(), language))).toList(),
                    p.params().stream().map(a -> new PageProviderContract.ParamView(a.name(),
                            a.options() == null ? "string" : "enum", a.required(), texts.resolve(a.label(), language),
                            a.options())).toList(),
                    p.minRefreshMs()));
        }
        return out;
    }

    public QueryResultDTO query(String providerId, PageProviderContract.QueryRequest request) {
        var provider = find(providerId);
        if (provider == null) {
            throw new PageProviderException(HttpStatus.NOT_FOUND, "pageProvider.unknown", "Unknown data provider");
        }
        if (request == null || request.pageId() == null) {
            throw new PageProviderException(HttpStatus.BAD_REQUEST, "pageProvider.invalidParams", "Page required");
        }
        access.require(request.pageId(), Permission.VIEW);
        boolean editor = access.can(request.pageId(), Permission.EDIT);
        JsonNode declared = editor ? null : requireDeclaredOnPublishedPage(request.pageId(), request.queryName(), providerId);
        var params = validate(provider, masking == null ? request.params() : masking.resolveValues(request.params()));
        if (!editor) {
            requirePinned(provider, declared, params);
        }
        int limit = request.limit() == null ? DEFAULT_LIMIT : request.limit();
        if (limit < 1 || limit > MAX_LIMIT) {
            throw new PageProviderException(HttpStatus.BAD_REQUEST, "pageProvider.invalidParams", "Limit out of range");
        }
        var reason = provider.unavailableReason();
        if (reason.isPresent()) {
            throw new PageProviderException(HttpStatus.SERVICE_UNAVAILABLE, reason.get(), "Data provider unavailable");
        }
        long start = System.currentTimeMillis();
        var read = provider.read(params, limit, request.pageId());
        // Reads can wait on an external service. Revoked VIEW or publication
        // must take effect before any returned data leaves this request.
        access.require(request.pageId(), Permission.VIEW);
        if (!access.can(request.pageId(), Permission.EDIT)) {
            requirePinned(provider, requireDeclaredOnPublishedPage(request.pageId(), request.queryName(), providerId), params);
        }
        var rows = read.rows().size() > limit ? read.rows().subList(0, limit) : read.rows();
        boolean hasMore = read.hasMore() || read.rows().size() > limit;
        var columns = provider.columns().stream().map(PageProviderContract.Column::name).toList();
        var result = new QueryResultDTO(columns, List.copyOf(rows), rows.size(),
                (int) (System.currentTimeMillis() - start), read.description(), hasMore);
        if (masking != null && masking.active()) {
            // a provider's personal columns, the page's declarations, and every undeclared key masked
            result = masking.mask(result, masking.forColumns(provider.personalColumns(), columns,
                    access.can(request.pageId(), Permission.EDIT) ? masking.workingDeclarations(request.pageId())
                            : masking.publishedDeclarations(request.pageId())));
        }
        return result;
    }

    private ai.octryx.capisco.privacy.PersonalDataMasking masking;

    /** Optional so that plain unit tests can build the service; in the application it is always there. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setMasking(ai.octryx.capisco.privacy.PersonalDataMasking masking) {
        this.masking = masking;
    }

    /**
     * A pinned parameter (a query text the provider runs as given) must read exactly like the literal value in the
     * published query - a viewer cannot send their own. A layout value with a placeholder cannot be pinned and is
     * refused as well: then the browser would decide after all.
     */
    static void requirePinned(PageDataProvider provider, JsonNode declared, Map<String, String> params) {
        var pinned = provider.pinnedParams();
        if (pinned == null || pinned.isEmpty()) {
            return;
        }
        for (String name : pinned) {
            JsonNode held = declared == null ? null : declared.path("params").get(name);
            String want = held == null || !held.isTextual() ? null : held.asText();
            String got = params.get(name);
            if (want == null || want.contains("${") || got == null || !normal(want).equals(normal(got))) {
                throw notOnPage();
            }
        }
    }

    private static String normal(String text) {
        return text.strip().replaceAll("\\s+", " ");
    }

    private JsonNode requireDeclaredOnPublishedPage(Long pageId, String queryName, String providerId) {
        AppBuilderPage page = pages.findById(pageId).orElseThrow(() -> notOnPage());
        if (page.getActiveVersion() == null || queryName == null || queryName.isBlank()) {
            throw notOnPage();
        }
        var version = versions.findByPageIdAndVersion(pageId, page.getActiveVersion());
        if (version == null) {
            throw notOnPage();
        }
        JsonNode layout;
        try {
            layout = json.readTree(version.getLayoutJson());
        } catch (Exception e) {
            throw notOnPage();
        }
        for (var q : layout.path("queries")) {
            if (queryName.equals(q.path("name").asText()) && "provider".equals(q.path("kind").asText())
                    && providerId.equals(q.path("providerId").asText())) {
                return q;
            }
        }
        throw notOnPage();
    }

    private static AccessDeniedException notOnPage() {
        return new AccessDeniedException("pageProvider.notOnPage");
    }

    static Map<String, String> validate(PageDataProvider provider, Map<String, Object> raw) {
        return validate(provider.params(), raw);
    }

    /** Declared names only, single values, required present, length and option limits (shared with page actions). */
    public static Map<String, String> validate(List<PageProviderContract.Param> declaredParams, Map<String, Object> raw) {
        var given = raw == null ? Map.<String, Object>of() : raw;
        var declared = declaredParams.stream()
                .collect(Collectors.toMap(PageProviderContract.Param::name, Function.identity()));
        for (var name : given.keySet()) {
            if (!declared.containsKey(name)) {
                throw invalid("Unknown parameter " + name);
            }
        }
        var out = new LinkedHashMap<String, String>();
        for (var param : declaredParams) {
            Object value = given.get(param.name());
            if (value != null && !(value instanceof String || value instanceof Number || value instanceof Boolean)) {
                throw invalid("Parameter " + param.name() + " must be a single value");
            }
            String text = value == null ? "" : value.toString().trim();
            if (text.isEmpty()) {
                if (param.required()) {
                    throw invalid("Parameter " + param.name() + " is required");
                }
                continue;
            }
            if (text.length() > param.maxLength()) {
                throw invalid("Parameter " + param.name() + " is too long");
            }
            if (param.options() != null && !param.options().contains(text)) {
                throw invalid("Parameter " + param.name() + " is not an allowed value");
            }
            out.put(param.name(), text);
        }
        return out;
    }

    private static PageProviderException invalid(String message) {
        return new PageProviderException(HttpStatus.BAD_REQUEST, "pageProvider.invalidParams", message);
    }

    private static String wireType(PageProviderContract.ColumnType type) {
        return type == PageProviderContract.ColumnType.bool ? "boolean" : type.name();
    }
}
