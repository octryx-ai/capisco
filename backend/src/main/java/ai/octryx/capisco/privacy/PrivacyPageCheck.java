package ai.octryx.capisco.privacy;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The page check's personal-data hints, each a request for a decision and never an error: {@code personalData.suggest}
 * (an undecided column looks personal), {@code personalData.computed} (a computed column reads a masked one and is
 * shown masked unless the page declares it) and {@code personalData.declared} / {@code declarationIgnored} (the page's
 * declarations, where "not personal" on a direct reference to a masked column has no effect).
 */
@Service
public class PrivacyPageCheck {

    public record Hint(String rule, String key, String column, String statement, String maskType, String suggestion,
                       String message, String textKey, Map<String, Object> values) {
    }

    private record Statement(String label, String sql, Long datasetId, String dataSourceKey, Map<String, String> names) {
        Statement(String label, String sql, Long datasetId, String dataSourceKey) {
            this(label, sql, datasetId, dataSourceKey, Map.of());
        }

        String shown(String output) {
            return names.getOrDefault(output, output);
        }
    }

    private List<PageStatementSource> compiled = List.of();

    /** Statements compiled from descriptions (chart queries); optional so plain unit tests can build the check. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setCompiled(List<PageStatementSource> compiled) {
        this.compiled = List.copyOf(compiled);
    }

    private final PiiClassifications classifications;
    private final DatasetRepository datasets;
    private final DataSourceRepository dataSources;

    public PrivacyPageCheck(PiiClassifications classifications, DatasetRepository datasets,
                            DataSourceRepository dataSources) {
        this.classifications = classifications;
        this.datasets = datasets;
        this.dataSources = dataSources;
    }

    public List<Hint> check(JsonNode layout) {
        List<Hint> out = new ArrayList<>();
        if (layout == null || !layout.isObject()) {
            return out;
        }
        PageDeclarations page = PageDeclarations.of(layout);
        Set<String> seen = new HashSet<>();
        Set<String> outputs = new HashSet<>();
        Set<String> directMasked = new HashSet<>();
        List<Statement> all = new ArrayList<>(statements(layout));
        for (PageStatementSource source : compiled) {
            for (PageStatementSource.Statement c : source.statements(layout)) {
                all.add(new Statement(c.label(), c.sql(), c.datasetId(), null, c.names()));
            }
        }
        for (Statement st : all) {
            List<Long> sources = sources(st);
            List<SqlLineage.Classified> decided = classifications.of(sources);
            SqlLineage.Result lineage = SqlLineage.analyse(st.sql(), decided);
            Set<String> decidedNames = new HashSet<>();
            for (SqlLineage.Classified c : decided) {
                decidedNames.add(SqlLineage.normal(c.column()));
            }
            for (SqlLineage.Output o : lineage.outputs()) {
                if (o.name() == null) {
                    continue;
                }
                String name = st.shown(o.name());
                outputs.add(name);
                String key = st.label() + "|" + name;
                if (!seen.add(key)) {
                    continue;
                }
                MaskType t = lineage.byName().get(o.name());
                if (t != null && !lineage.computed().contains(o.name())) {
                    directMasked.add(name);
                }
                if (o.computed() && !page.notPersonal().contains(name) && !page.masked().containsKey(name)
                        && !page.byKey().containsKey(name)) {
                    out.add(hint("personalData.computed", key, name, st.label(), MaskType.FULL.name(), null,
                            "Column \"{{column}}\" in {{statement}} is computed from personal data and is shown fully"
                                    + " masked while masking is on. If it is not personal (a count, a hash), declare it"
                                    + " on the page."));
                    continue;
                }
                if (t == null && !o.computed() && !decidedNames.contains(o.name())
                        && !page.masked().containsKey(name) && !page.notPersonal().contains(name)) {
                    PiiSuggestions.Rule r = PiiSuggestions.suggest(name);
                    if (r != null) {
                        out.add(hint("personalData.suggest", key, name, st.label(), null, r.type().name(),
                                "Column \"{{column}}\" in {{statement}} looks like personal data ({{label}}). Mark the"
                                        + " source column in the data management, or declare it on the page.",
                                Map.of("label", r.label())));
                    }
                }
            }
        }
        page.masked().forEach((column, type) -> out.add(hint("personalData.declared", "declared|" + column, column,
                null, type.name(), null, "The page masks column \"{{column}}\" as {{maskType}}.")));
        page.byKey().forEach((column, k) -> out.add(hint("personalData.declared", "declared|" + column, column, null,
                PageDeclarations.BY_KEY, null, "The page masks column \"{{column}}\" row by row as the field named in"
                        + " column \"{{keyColumn}}\"; fields nobody classified are masked fully.",
                Map.of("keyColumn", k.keyColumn()))));
        for (String column : page.notPersonal()) {
            boolean ignored = directMasked.contains(column);
            out.add(hint(ignored ? "personalData.declarationIgnored" : "personalData.declared", "declared|" + column,
                    column, null, PageDeclarations.NONE, null, ignored
                            ? "Column \"{{column}}\" is a direct reference to a masked source column; the page cannot"
                            + " declare it non-personal - that is decided in the data management."
                            : "The page declares column \"{{column}}\" non-personal."));
        }
        return out;
    }

    /**
     * A result column of the page that shows personal data - for the report check's "no personal data" gate
     *. {@code reason}: {@code source} (direct reference to a classified source
     * column, masked or not), {@code computed} (computed from one, not declared non-personal), {@code declared} (the
     * page masks it), {@code suggested} (nobody decided, the name looks personal), {@code unknown} (the columns
     * cannot be told before run time, e.g. {@code select *}).
     */
    public record PersonalColumn(String statement, String column, String reason) {
    }

    /** Every result column of the layout's statements that shows (or may show) personal data; fail-closed. */
    public List<PersonalColumn> personalColumns(JsonNode layout) {
        List<PersonalColumn> out = new ArrayList<>();
        if (layout == null || !layout.isObject()) {
            return out;
        }
        PageDeclarations page = PageDeclarations.of(layout);
        List<Statement> all = new ArrayList<>(statements(layout));
        for (PageStatementSource source : compiled) {
            for (PageStatementSource.Statement c : source.statements(layout)) {
                all.add(new Statement(c.label(), c.sql(), c.datasetId(), null, c.names()));
            }
        }
        Set<String> seen = new HashSet<>();
        for (Statement st : all) {
            List<SqlLineage.Classified> decided = classifications.of(sources(st));
            SqlLineage.Result lineage = SqlLineage.analyse(st.sql(), decided);
            Set<String> decidedNames = new HashSet<>();
            for (SqlLineage.Classified c : decided) {
                decidedNames.add(SqlLineage.normal(c.column()));
            }
            if (lineage.outputs().isEmpty()) {
                out.add(new PersonalColumn(st.label(), "*", "unknown"));
                continue;
            }
            for (SqlLineage.Output o : lineage.outputs()) {
                if (o.name() == null) {
                    if (seen.add(st.label() + "|*")) out.add(new PersonalColumn(st.label(), "*", "unknown"));
                    continue;
                }
                String name = st.shown(o.name());
                if (!seen.add(st.label() + "|" + name)) {
                    continue;
                }
                MaskType t = lineage.byName().get(o.name());
                String reason = null;
                if (t != null && !lineage.computed().contains(o.name())) {
                    reason = "source";
                } else if (page.masked().containsKey(name) || page.byKey().containsKey(name)) {
                    reason = "declared";
                } else if (o.computed() && !page.notPersonal().contains(name)) {
                    reason = "computed";
                } else if (t == null && !o.computed() && !decidedNames.contains(o.name())
                        && !page.notPersonal().contains(name) && PiiSuggestions.suggest(name) != null) {
                    reason = "suggested";
                }
                if (reason != null) {
                    out.add(new PersonalColumn(st.label(), name, reason));
                }
            }
        }
        return out;
    }

    private Hint hint(String rule, String key, String column, String statement, String maskType, String suggestion,
                      String message) {
        return hint(rule, key, column, statement, maskType, suggestion, message, Map.of());
    }

    private Hint hint(String rule, String key, String column, String statement, String maskType, String suggestion,
                      String message, Map<String, Object> extra) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("column", column);
        if (statement != null) {
            values.put("statement", statement);
        }
        if (maskType != null) {
            values.put("maskType", maskType);
        }
        if (suggestion != null) {
            values.put("suggestion", suggestion);
        }
        values.putAll(extra);
        String text = message;
        for (var e : values.entrySet()) {
            text = text.replace("{{" + e.getKey() + "}}", String.valueOf(e.getValue()));
        }
        return new Hint(rule, key, column, statement, maskType, suggestion, text, "pageCheck.privacy." + rule.substring(13),
                values);
    }

    private List<Long> sources(Statement st) {
        List<Long> ids = new ArrayList<>();
        if (st.datasetId() != null) {
            datasets.findById(st.datasetId()).ifPresent(d -> d.getAllDataSources().forEach(x -> ids.add(x.getId())));
        } else if (st.dataSourceKey() != null) {
            dataSources.findFirstByExternalDatabaseName(st.dataSourceKey()).ifPresent(d -> ids.add(d.getId()));
        }
        return ids;
    }

    /** The statements of a layout with the dataset (or external source) they run on. */
    private static List<Statement> statements(JsonNode layout) {
        List<Statement> out = new ArrayList<>();
        int i = 0;
        for (JsonNode q : layout.path("queries")) {
            String kind = q.path("kind").asText("sql");
            if (kind.equals("sql") && q.path("sql").isTextual()) {
                out.add(new Statement(q.path("name").asText("#" + i), placeholdersAsNull(q.path("sql").asText()),
                        id(q.path("datasetId")), null));
            }
            i++;
        }
        Deque<JsonNode> todo = new ArrayDeque<>();
        todo.push(layout.path("containers"));
        while (!todo.isEmpty()) {
            JsonNode n = todo.pop();
            if (n.isObject() && n.has("type") && n.path("properties").isObject()) {
                JsonNode props = n.path("properties");
                Long dataset = id(props.hasNonNull("dataset") ? props.path("dataset") : n.path("dataset"));
                String source = props.hasNonNull("dataSource") ? props.path("dataSource").asText(null) : null;
                for (String k : List.of("query", "detailQuery", "sql")) {
                    String sql = props.path(k).asText("");
                    if (sql.trim().toLowerCase().matches("^(select|with)\\b[\\s\\S]*") && (dataset != null || source != null)) {
                        out.add(new Statement(n.path("id").asText("?") + " (" + n.path("type").asText() + ")",
                                placeholdersAsNull(sql), dataset, dataset == null ? source : null));
                    }
                }
            }
            if (n.isContainerNode()) {
                n.forEach(todo::push);
            }
        }
        return out;
    }

    static String placeholdersAsNull(String sql) {
        return sql.replaceAll("\\{\\{[^}]+}}|\\$\\{[^}]+}|\\$tabParam\\b", "NULL");
    }

    private static Long id(JsonNode node) {
        String text = node == null ? "" : node.asText("").trim();
        return text.matches("\\d{1,18}") ? Long.valueOf(text) : null;
    }
}
