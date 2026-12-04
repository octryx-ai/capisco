package ai.octryx.capisco.privacy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The one place answers are masked before they leave the server, after filters ran on the real values.
 * Masks handed to a user are remembered so a click on a masked value still finds the real rows.
 */
@Service
public class PersonalDataMasking {

    /** Which mask a result column gets; null = none. */
    @FunctionalInterface
    public interface ColumnMasks {
        MaskType typeOf(String column);

        /** Columns whose mask depends on the row (a page's BY_KEY declaration). */
        default boolean perRow(String column) {
            return false;
        }

        default MaskType typeOf(String column, Map<String, Object> row) {
            return typeOf(column);
        }

        ColumnMasks NONE = c -> null;
    }

    private static final ObjectMapper JSON = new ObjectMapper().findAndRegisterModules();

    private final MaskingSwitch masking;
    private final PiiClassifications classifications;
    private final MaskedRefStore refs;
    private final MaskingKeys keys;
    private final AppBuilderPageAccessService access;
    private final DatasetRepository datasets;
    private final AppBuilderPageRepository pages;
    private final AppBuilderPageVersionRepository versions;

    public PersonalDataMasking(MaskingSwitch masking, PiiClassifications classifications, MaskedRefStore refs,
                               MaskingKeys keys, AppBuilderPageAccessService access, DatasetRepository datasets,
                               AppBuilderPageRepository pages, AppBuilderPageVersionRepository versions) {
        this.masking = masking;
        this.classifications = classifications;
        this.refs = refs;
        this.keys = keys;
        this.access = access;
        this.datasets = datasets;
        this.pages = pages;
        this.versions = versions;
    }

    /**
     * Free SQL of a builder on a dataset (the App Builder preview, the MCP test tool): masked like the published
     * page would be, with the declarations of the page's working revision.
     */
    public QueryResultDTO maskDatasetAnswer(Long datasetId, String sql, Long pageId, QueryResultDTO result) {
        if (result == null || !active()) {
            return result;
        }
        return maskDatasetAnswer(datasetId, sql, workingDeclarations(pageId), result);
    }

    /** As above, with the declarations of a layout the caller already holds (the assistant's page). */
    public QueryResultDTO maskDatasetAnswer(Long datasetId, String sql, PageDeclarations page, QueryResultDTO result) {
        if (result == null || !active()) {
            return result;
        }
        List<Long> sources = new ArrayList<>();
        datasets.findById(datasetId).ifPresent(d -> d.getAllDataSources().forEach(x -> sources.add(x.getId())));
        return mask(result, forSql(sql, sources, page));
    }

    /** The declarations of a page's working revision (draft, else active, else latest); none without a page. */
    public PageDeclarations workingDeclarations(Long pageId) {
        return PageDeclarations.of(workingLayout(pageId));
    }

    /** The layout of a page's working revision, as the builder's editor holds it; null when there is none. */
    public JsonNode workingLayout(Long pageId) {
        if (pageId == null) {
            return null;
        }
        return pages.findById(pageId).map(page -> {
            Integer target = page.getDraftVersion() != null ? page.getDraftVersion() : page.getActiveVersion();
            var version = target != null ? versions.findByPageIdAndVersion(pageId, target) : null;
            if (version == null) {
                version = versions.findFirstByPageIdOrderByVersionDesc(pageId);
            }
            try {
                return version == null || version.getLayoutJson() == null ? null : JSON.readTree(version.getLayoutJson());
            } catch (Exception e) {
                return null;
            }
        }).orElse(null);
    }

    /** The declarations of a page's published revision; none when unpublished. */
    public PageDeclarations publishedDeclarations(Long pageId) {
        if (pageId == null) {
            return PageDeclarations.none();
        }
        return pages.findById(pageId).map(page -> {
            var version = page.getActiveVersion() != null ? versions.findByPageIdAndVersion(pageId, page.getActiveVersion()) : null;
            try {
                return version == null || version.getLayoutJson() == null ? PageDeclarations.none()
                        : PageDeclarations.of(JSON.readTree(version.getLayoutJson()));
            } catch (Exception e) {
                return PageDeclarations.none();
            }
        }).orElse(PageDeclarations.none());
    }

    /** The application's mapper, so a masked answer is written like the unmasked one (dates, naming). */
    private ObjectMapper mapper = JSON;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setMapper(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    public boolean active() {
        return masking.active();
    }

    // ------------------------------------------------------------------ which columns

    /** The masks of a statement's result columns on these data sources. */
    public ColumnMasks forSql(String sql, Collection<Long> dataSourceIds, PageDeclarations page) {
        List<SqlLineage.Classified> decided = classifications.of(dataSourceIds);
        return combine(SqlLineage.analyse(sql, decided), page, decided);
    }

    /**
     * For statements whose result columns cannot be traced (Cypher): every column named like a masked column of
     * these data sources is masked with that column's type - by name, the fail-closed side.
     */
    public ColumnMasks forNames(Collection<Long> dataSourceIds, PageDeclarations page) {
        PageDeclarations d = page == null ? PageDeclarations.none() : page;
        Map<String, MaskType> names = new java.util.HashMap<>();
        for (SqlLineage.Classified c : classifications.of(dataSourceIds)) {
            if (c.type() != null) {
                names.merge(SqlLineage.normal(c.column()), c.type(), (a, b) -> a == b ? a : MaskType.FULL);
            }
        }
        return column -> {
            String n = SqlLineage.normal(column);
            MaskType t = names.get(n);
            return t != null ? t : d.masked().get(n);
        };
    }

    static ColumnMasks combine(SqlLineage.Result lineage, PageDeclarations page) {
        return combine(lineage, page, List.of());
    }

    static ColumnMasks combine(SqlLineage.Result lineage, PageDeclarations page, List<SqlLineage.Classified> decided) {
        return new LineageColumnMasks(lineage, page, decided);
    }

    /**
     * A provider's answer: its declared mask types, then the page's declarations. A value under a key the provider
     * did not declare is masked fully - an answer we cannot account for is not passed on raw.
     */
    public ColumnMasks forColumns(Map<String, MaskType> declared, Collection<String> known, PageDeclarations page) {
        PageDeclarations d = page == null ? PageDeclarations.none() : page;
        java.util.Set<String> knownNames = new java.util.HashSet<>();
        for (String k : known) {
            knownNames.add(SqlLineage.normal(k));
        }
        Map<String, MaskType> own = new LinkedHashMap<>();
        declared.forEach((k, v) -> own.put(SqlLineage.normal(k), v));
        return column -> {
            String n = SqlLineage.normal(column);
            if (own.containsKey(n) && own.get(n) != null) {
                return own.get(n);
            }
            if (d.masked().containsKey(n)) {
                return d.masked().get(n);
            }
            return knownNames.contains(n) ? null : MaskType.FULL;
        };
    }

    // ------------------------------------------------------------------ masking

    /** A masked copy of a query result (the columns and counts stay). */
    public QueryResultDTO mask(QueryResultDTO result, ColumnMasks masks) {
        if (result == null || result.getRows() == null) {
            return result;
        }
        QueryResultDTO out = new QueryResultDTO(result.getColumns(), maskRows(result.getRows(), masks),
                result.getTotalRows(), result.getExecutionTimeMs(), result.getQuery(), result.isHasMore());
        return out;
    }

    public List<Map<String, Object>> maskRows(List<Map<String, Object>> rows, ColumnMasks masks) {
        if (rows == null || rows.isEmpty()) {
            return rows;
        }
        Map<String, MaskType> types = new java.util.HashMap<>(); // null values: "no mask", asked once per column
        Map<String, String> handedOut = new LinkedHashMap<>();
        List<Map<String, Object>> out = new ArrayList<>(rows.size());
        PiiMasker masker = keys.masker();
        for (Map<String, Object> row : rows) {
            if (row == null) {
                out.add(null);
                continue;
            }
            Map<String, Object> copy = new LinkedHashMap<>(row.size());
            for (Map.Entry<String, Object> e : row.entrySet()) {
                MaskType t;
                if (masks.perRow(e.getKey())) {
                    t = masks.typeOf(e.getKey(), row);
                } else {
                    if (!types.containsKey(e.getKey())) {
                        types.put(e.getKey(), masks.typeOf(e.getKey()));
                    }
                    t = types.get(e.getKey());
                }
                Object v = e.getValue();
                if (t == null || v == null) {
                    copy.put(e.getKey(), v);
                    continue;
                }
                Object masked = masker.mask(t, structured(v) ? text(v) : v);
                copy.put(e.getKey(), masked);
                remember(handedOut, masked, v);
            }
            out.add(copy);
        }
        refs.register(access.currentUsername(), handedOut);
        return out;
    }

    /**
     * A payload that no longer says where its rows came from: a value is masked when its key names a masked column anywhere.
     * JSON inside text fields is masked too; the answer is a JSON tree Spring writes like the original.
     */
    public JsonNode maskTree(Object body) {
        JsonNode tree = body instanceof JsonNode n ? n.deepCopy() : mapper.valueToTree(body);
        Map<String, MaskType> names = classifications.maskedNames();
        if (names.isEmpty()) {
            return tree;
        }
        Map<String, String> handedOut = new LinkedHashMap<>();
        JsonNode out = new JsonTreeMasking(keys.masker(), names, handedOut).walk(tree, 0);
        refs.register(access.currentUsername(), handedOut);
        return out;
    }

    /** {@link #maskTree} on JSON text - for answers written by another JSON library (the HTTP layer's). */
    public String maskJson(String json) {
        try {
            return JSON.writeValueAsString(maskTree(JSON.readTree(json)));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("Not JSON", e);
        }
    }

    // ------------------------------------------------------------------ the way back

    /**
     * Values a page sends for a statement (placeholders, filter parameters): a mask that was handed to this user is
     * replaced by its value, so a click on a masked value still finds that value's rows.
     */
    public Map<String, Object> resolveValues(Map<String, Object> values) {
        if (values == null || values.isEmpty() || values.values().stream().noneMatch(PiiMasker::isMasked)) {
            return values;
        }
        String user = access.currentUsername();
        Map<String, Object> out = new LinkedHashMap<>(values);
        out.replaceAll((k, v) -> resolveOne(user, v));
        return out;
    }

    public List<Object> resolveParams(List<Object> params) {
        if (params == null || params.isEmpty() || params.stream().noneMatch(PiiMasker::isMasked)) {
            return params;
        }
        String user = access.currentUsername();
        List<Object> out = new ArrayList<>(params.size());
        for (Object p : params) {
            out.add(resolveOne(user, p));
        }
        return out;
    }

    private Object resolveOne(String user, Object v) {
        if (!PiiMasker.isMasked(v)) {
            return v;
        }
        String real = refs.resolve(user, (String) v);
        return real != null ? real : v;
    }

    // ------------------------------------------------------------------ helpers

    private static boolean structured(Object v) {
        return v instanceof Map<?, ?> || v instanceof Collection<?> || v.getClass().isArray();
    }

    private static String text(Object v) {
        try {
            return JSON.writeValueAsString(v);
        } catch (Exception e) {
            return String.valueOf(v);
        }
    }

    static void remember(Map<String, String> handedOut, Object masked, Object real) {
        if (masked instanceof String m && real != null && handedOut.size() < MaskedRefStore.MAX_PER_ANSWER) {
            String r = real instanceof String s ? s : String.valueOf(real);
            if (!m.equals(r) && r.length() <= 1024) {
                handedOut.putIfAbsent(m, r);
            }
        }
    }
}
