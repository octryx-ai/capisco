package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.datamanagement.dataset.controller.DatasetController;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static ai.octryx.capisco.mcp.tool.McpToolFactory.*;

/** Data sets and queries: what can be queried, and trying a query before a widget uses it. */
@Configuration
public class DataTools {

    static final Pattern PLACEHOLDER = Pattern.compile("\\$\\{([^}]+)}");
    private final DatasetController datasets;
    private final TranslationRepository translations;
    private final PageTools pages;
    private ai.octryx.capisco.datamanagement.dataset.controller.DatabaseMetadataController metadata;
    private ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository sources;

    @org.springframework.beans.factory.annotation.Autowired
    void setSources(ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository sources) {
        this.sources = sources;
    }

    @org.springframework.beans.factory.annotation.Autowired
    void setMetadata(@Lazy ai.octryx.capisco.datamanagement.dataset.controller.DatabaseMetadataController metadata) {
        this.metadata = metadata;
    }

    public DataTools(@Lazy DatasetController datasets, TranslationRepository translations, PageTools pages) {
        this.datasets = datasets;
        this.translations = translations;
        this.pages = pages;
    }

    /** Fills ${...} the way the browser does: quoted placeholders get the escaped text, others a literal. */
    String fill(String sql, JsonNode values) {
        if (sql.contains("{{")) {
            throw new IllegalArgumentException("{{...}} bindings are resolved in the browser; replace them with concrete values in sql.");
        }
        Matcher m = PLACEHOLDER.matcher(sql);
        StringBuilder out = new StringBuilder();
        List<String> missing = new ArrayList<>();
        while (m.find()) {
            String name = m.group(1).trim();
            String value;
            if (name.startsWith("t:")) {
                String key = name.substring(2).trim();
                value = translations.findByLanguageCodeAndNamespaceAndTranslationKey("en", "translation", key)
                        .map(e -> e.getTranslationValue()).orElse(key);
            } else if (name.equals("user.language")) {
                value = "en";
            } else if (values != null && values.has(name)) {
                value = values.get(name).asText();
            } else {
                missing.add(name);
                value = "";
            }
            boolean quoted = m.start() > 0 && sql.charAt(m.start() - 1) == '\'' && m.end() < sql.length() && sql.charAt(m.end()) == '\'';
            String escaped = value.replace("'", "''");
            String literal = quoted || value.matches("-?\\d+(\\.\\d+)?") ? escaped : "'" + escaped + "'";
            m.appendReplacement(out, Matcher.quoteReplacement(literal));
        }
        m.appendTail(out);
        if (!missing.isEmpty()) {
            throw new IllegalArgumentException("Give values for these placeholders (values: {\"name\": \"…\"}): " + missing);
        }
        return out.toString();
    }

    @Bean McpTool listDatasets() {
        return read("list_datasets", "List data sets", "The data sets you may query (id, name, data source, description). Page "
                        + "queries name a datasetId (as a string in the layout). The server adds the data source's tenant filter "
                        + "(when it has a tenant column) and the viewer's row-level security.",
                schema(props()), a -> body(datasets.getAllDatasets(null)));
    }

    @Bean McpTool datasetColumns() {
        return read("dataset_columns", "Columns of a data set", "The registered active columns of a data set with their types. "
                        + "Often empty for VIRTUAL data sets: then use source_schema for the tables and columns, and test_query "
                        + "to see what a SELECT really returns.",
                schema(props("datasetId", num("Data set id")), "datasetId"), a -> body(datasets.getActiveColumns(id(a, "datasetId"))));
    }

    @Bean McpTool listDataSources() {
        return read("list_data_sources", "List data sources", "The data sources (id, uuid, name, driver, database, tenant column). "
                        + "Workflow dataQueryNode configurations name a data source by its numeric id (dataSourceId); exports "
                        + "carry the uuid and the import maps it back. The tenant column "
                        + "is what the server filters on for users who do not reach every tenant.",
                schema(props()),
                a -> sources.findAll().stream().map(d -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", d.getId());
                    m.put("uuid", d.getUuid());
                    m.put("name", d.getName());
                    m.put("driver", d.getDriverClass());
                    m.put("database", d.getDatabase());
                    m.put("tenantColumn", d.getTenantColumn());
                    return (Object) m;
                }).toList());
    }

    @Bean McpTool sourceSchema() {
        return read("source_schema", "Tables of a data source", "The tables (without table) or the columns of one table of the "
                        + "database behind a data set - use it when dataset_columns is empty (virtual data sets over a database).",
                schema(props("datasetId", num("Data set id"), "table", str("Optional table name for its columns"),
                        "schema", str("Schema/database: filters the table list, or names the table's schema"),
                        "nameContains", str("Filter the table list by name (case-insensitive)")), "datasetId"),
                a -> {
                    var dataset = (ai.octryx.capisco.datamanagement.dataset.dto.DatasetDTO) body(datasets.getDatasetById(id(a, "datasetId")));
                    Long source = dataset.getDataSourceId();
                    if (source == null) throw new IllegalArgumentException("This data set has no database source.");
                    String table = optText(a, "table");
                    if (table != null) return body(metadata.getTableColumns(source, table, optText(a, "schema"), null));
                    // Large databases have thousands of tables: filter, and return at most 200.
                    String schemaFilter = optText(a, "schema"), nameFilter = optText(a, "nameContains");
                    List<Map<String, Object>> all = new ArrayList<>();
                    Object tables = body(metadata.getTables(source, null));
                    if (tables instanceof List<?> l) for (Object o : l) if (o instanceof Map<?, ?> t) {
                        String name = String.valueOf(t.containsKey("name") ? t.get("name") : t.get("tableName"));
                        String sch = String.valueOf(t.containsKey("schema") ? t.get("schema") : t.get("tableSchema"));
                        if (schemaFilter != null && !schemaFilter.equalsIgnoreCase(sch)) continue;
                        if (nameFilter != null && !name.toLowerCase().contains(nameFilter.toLowerCase())) continue;
                        all.add(map(t));
                    }
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("total", all.size());
                    out.put("tables", all.subList(0, Math.min(200, all.size())));
                    if (all.size() > 200) out.put("hint", "More than 200 tables - narrow with schema or nameContains.");
                    return out;
                });
    }

    @Bean McpTool testQuery() {
        return read("test_query", "Run a query", "Runs a SELECT on a data set with at most 50 rows, as the signed-in user (tenant "
                        + "filter and row-level security apply). Either give datasetId + sql, or pageId + queryName to run a page's "
                        + "query from its draft. ${...} placeholders are filled from values (${t:key} with the English text). "
                        + "Returns columns, rows, the SQL actually executed and the time.",
                schema(props("datasetId", num("Data set id (with sql)"), "sql", str("SELECT/WITH statement (with datasetId)"),
                        "pageId", num("Page id (with queryName)"), "queryName", str("Name of the page query (with pageId)"),
                        "values", obj("Values for ${...} placeholders, e.g. {\"param.ticket_id\": \"42\", \"input.search\": \"x\"}"),
                        "limit", num("Rows, at most 50 (default 20)"))),
                a -> {
                    long dataset;
                    String sql;
                    if (a.has("pageId")) {
                        JsonNode layout = (JsonNode) pages.load(id(a, "pageId"), false).get("layout");
                        String name = text(a, "queryName");
                        JsonNode q = null;
                        for (JsonNode x : layout.path("queries")) if (name.equals(x.path("name").asText())) q = x;
                        if (q == null) throw new IllegalArgumentException("The page has no query \"" + name + "\".");
                        if (!"sql".equals(q.path("kind").asText("sql"))) throw new IllegalArgumentException("Only SQL page queries can be run here.");
                        dataset = q.path("datasetId").asLong();
                        sql = q.path("sql").asText();
                    } else {
                        dataset = id(a, "datasetId");
                        sql = text(a, "sql");
                    }
                    QueryRequestDTO request = new QueryRequestDTO();
                    request.setQuery(fill(sql, a.get("values")));
                    request.setLimit(Math.max(1, Math.min(50, a.path("limit").asInt(20))));
                    request.setQueryName("mcp:test_query");
                    // Kept as the service returns it: the MCP answer is written by the application's mapper (SQL arrays, dates).
                    var result = (ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO) body(datasets.executeQuery(dataset, request));
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("columns", result.getColumns());
                    int limit = request.getLimit();
                    List<Map<String, Object>> rows = result.getRows() == null ? List.of() : result.getRows();
                    // A LIMIT inside the SQL can exceed the tool's limit; the answer still holds at most `limit` rows.
                    out.put("rows", rows.size() > limit ? rows.subList(0, limit) : rows);
                    out.put("totalRows", result.getTotalRows());
                    out.put("hasMore", result.isHasMore() || rows.size() > limit);
                    out.put("executionTimeMs", result.getExecutionTimeMs());
                    out.put("query", result.getQuery());
                    out.put("tenantFilter", "Added by the server for users who do not reach every tenant (on the data source's "
                            + "tenant column, see list_data_sources); administrators reaching all tenants see no filter in 'query'.");
                    return out;
                });
    }
}
