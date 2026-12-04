package ai.octryx.capisco.reports.check;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.privacy.PrivacyPageCheck;
import ai.octryx.capisco.reports.ReportLayout;
import ai.octryx.capisco.tenant.TenantFilterService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The report check: does the report show personal data, is it held to tenants, are
 * its print settings valid. {@code noPersonalData} is the hard gate the e-mail stage will use for PDF attachments -
 * fail-closed: anything that cannot be ruled out counts.
 */
@Service
public class ReportCheckService {

    static final Set<String> INTERACTIVE = Set.of("button", "buttongroup", "input", "textarea", "select", "multiselect",
            "checkbox", "radiogroup", "switch", "datepicker", "slider", "filepicker", "filterbar", "parameterform", "form",
            "formbuilder", "modal");

    static final String DRILL_SUFFIX = " (chart drill)";

    /** What the check needs to know about a dataset or source; overridable for tests. */
    public interface Sources {
        /** Data sources of a dataset; empty when unknown. */
        List<DataSource> ofDataset(Long datasetId);

        DataSource byKey(String key);

        boolean hasTableRules(Long dataSourceId);
    }

    private final PrivacyPageCheck privacy;
    private final Sources sources;

    public ReportCheckService(PrivacyPageCheck privacy, Sources sources) {
        this.privacy = privacy;
        this.sources = sources;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> check(Long pageId, String version, JsonNode layout) {
        List<Map<String, Object>> findings = new ArrayList<>();
        boolean isReport = ReportLayout.isReport(layout);
        if (!isReport) {
            findings.add(finding("report.notReport", "error", "The page is not a report (settings.pageType is not \"report\").", Map.of()));
        }
        for (String problem : ReportLayout.settingsProblems(layout)) {
            findings.add(finding("report.settings", "error", "Print settings: " + problem + ".", Map.of("problem", problem)));
        }
        for (String[] p : ReportLayout.parameterProblems(layout)) {
            findings.add(finding("report.parameter", "error", "Parameter " + p[0] + ": " + p[1] + ".",
                    Map.of("parameter", p[0], "problem", p[1])));
        }

        // ---- personal data
        // the rows behind a chart point (" (chart drill)") are never printed: a PDF has no drill
        List<PrivacyPageCheck.PersonalColumn> personal = privacy.personalColumns(layout).stream()
                .filter(c -> !c.statement().endsWith(DRILL_SUFFIX)).toList();
        boolean unknownOnly = !personal.isEmpty() && personal.stream().allMatch(c -> c.reason().equals("suggested") || c.reason().equals("unknown"));
        String personalData = personal.isEmpty() ? "none" : unknownOnly ? "unknown" : "present";
        List<Map<String, Object>> personalColumns = new ArrayList<>();
        List<String> columnNames = new ArrayList<>();
        for (PrivacyPageCheck.PersonalColumn c : personal) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("statement", c.statement());
            m.put("column", c.column());
            m.put("reason", c.reason());
            personalColumns.add(m);
            columnNames.add(c.statement() + ": " + c.column());
        }
        if (personalData.equals("present")) {
            findings.add(finding("report.personalData", "hint", "The report shows personal data ("
                    + String.join(", ", columnNames) + ") - it cannot be sent as a PDF attachment.", Map.of("columns", columnNames)));
        } else if (personalData.equals("unknown")) {
            findings.add(finding("report.personalDataUnknown", "hint", "Personal data cannot be ruled out ("
                    + String.join(", ", columnNames) + ") - decide the columns in the data management or declare them on the page.",
                    Map.of("columns", columnNames)));
        }

        // ---- tenant scope
        String tenantScope = "filtered";
        for (Statement st : statements(layout)) {
            if (!scoped(st)) {
                tenantScope = "unscoped";
                findings.add(finding("report.unscopedSource", "error", "Query " + st.label()
                        + " reads a source without a tenant filter (no tenant column, user column, table rule or tenant-free declaration).",
                        Map.of("statement", st.label())));
            }
        }
        List<String> tenantParameters = new ArrayList<>();
        for (JsonNode p : ReportLayout.parameters(layout)) {
            if ("tenant".equals(p.path("type").asText())) tenantParameters.add(p.path("name").asText());
        }
        String queryText = layout.path("queries").toString() + layout.path("containers").toString();
        if (tenantParameters.isEmpty()) {
            findings.add(finding("report.tenantParameter", "hint", "The report has no tenant parameter: it shows all tenants"
                    + " the reader can see.", Map.of()));
        } else {
            boolean used = false;
            for (String name : tenantParameters) {
                if (queryText.contains("report." + name)) used = true;
                else findings.add(finding("report.tenantParameterUnused", "hint", "The tenant parameter " + name
                        + " is used by no query.", Map.of("parameter", name)));
            }
            if (used && !tenantScope.equals("unscoped")) tenantScope = "parameter";
        }

        // ---- interactive components
        for (JsonNode c : components(layout)) {
            String type = c.path("type").asText("");
            if (INTERACTIVE.contains(type) && !c.path("print").path("hide").isBoolean()) {
                findings.add(finding("report.interactiveOnly", "hint", "Component " + c.path("id").asText("?") + " (" + type
                        + ") is interactive and is left out of the print.", Map.of("component", c.path("id").asText("?"))));
            }
        }

        boolean noPersonalData = personalData.equals("none");
        boolean tenantScoped = !tenantScope.equals("unscoped");
        boolean errors = findings.stream().anyMatch(f -> "error".equals(f.get("severity")));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pageId", pageId);
        out.put("version", version);
        out.put("isReport", isReport);
        out.put("personalData", personalData);
        out.put("noPersonalData", noPersonalData);
        out.put("tenantScope", tenantScope);
        out.put("tenantScoped", tenantScoped);
        out.put("attachmentAllowed", noPersonalData && tenantScoped && !errors);
        out.put("personalColumns", personalColumns);
        out.put("findings", findings);
        out.put("privacy", privacy.check(layout));
        return out;
    }

    private boolean scoped(Statement st) {
        List<DataSource> list = st.datasetId() != null ? sources.ofDataset(st.datasetId())
                : st.dataSourceKey() != null && sources.byKey(st.dataSourceKey()) != null ? List.of(sources.byKey(st.dataSourceKey())) : List.of();
        if (list.isEmpty()) return false;
        for (DataSource s : list) {
            boolean declared = TenantFilterService.isTenantFree(s)
                    || (s.getTenantColumn() != null && !s.getTenantColumn().isBlank())
                    || (s.getUserColumn() != null && !s.getUserColumn().isBlank())
                    || sources.hasTableRules(s.getId());
            if (!declared) return false;
        }
        return true;
    }

    record Statement(String label, Long datasetId, String dataSourceKey) {
    }

    /** The statements of the layout with where they run (page queries and component statements). */
    static List<Statement> statements(JsonNode layout) {
        List<Statement> out = new ArrayList<>();
        int i = 0;
        for (JsonNode q : layout.path("queries")) {
            String kind = q.path("kind").asText("sql");
            if (kind.equals("sql") || kind.equals("chart")) {
                Long dataset = id(q.path("datasetId"));
                String key = q.hasNonNull("dataSource") ? q.path("dataSource").asText(null) : null;
                if (dataset != null || key != null || q.path("sql").isTextual() || kind.equals("chart")) {
                    out.add(new Statement(q.path("name").asText("#" + i), dataset, dataset == null ? key : null));
                }
            }
            i++;
        }
        for (JsonNode n : components(layout)) {
            JsonNode props = n.path("properties");
            Long dataset = id(props.hasNonNull("dataset") ? props.path("dataset") : n.path("dataset"));
            String source = props.hasNonNull("dataSource") ? props.path("dataSource").asText(null) : null;
            for (String k : List.of("query", "detailQuery", "sql")) {
                String sql = props.path(k).asText("");
                if (sql.trim().toLowerCase().matches("^(select|with)\\b[\\s\\S]*")) {
                    out.add(new Statement(n.path("id").asText("?") + " (" + n.path("type").asText() + ")", dataset,
                            dataset == null ? source : null));
                }
            }
        }
        return out;
    }

    static List<JsonNode> components(JsonNode layout) {
        List<JsonNode> out = new ArrayList<>();
        Deque<JsonNode> todo = new ArrayDeque<>();
        todo.push(layout.path("containers"));
        while (!todo.isEmpty()) {
            JsonNode n = todo.pop();
            if (n.isObject() && n.has("type") && n.has("id")) out.add(n);
            if (n.isObject()) {
                JsonNode children = n.path("components");
                if (children.isArray()) children.forEach(todo::push);
                JsonNode tabs = n.path("tabs");
                if (tabs.isArray()) tabs.forEach(todo::push);
            } else if (n.isArray()) {
                n.forEach(todo::push);
            }
        }
        return out;
    }

    private static Long id(JsonNode node) {
        String text = node == null ? "" : node.asText("").trim();
        return text.matches("\\d{1,18}") ? Long.valueOf(text) : null;
    }

    private static Map<String, Object> finding(String rule, String severity, String message, Map<String, Object> values) {
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("rule", rule);
        f.put("severity", severity);
        f.put("message", message);
        f.put("textKey", "reportCheck." + rule.substring("report.".length()));
        f.put("values", values);
        return f;
    }
}
