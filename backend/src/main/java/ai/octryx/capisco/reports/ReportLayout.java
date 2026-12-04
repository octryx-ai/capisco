package ai.octryx.capisco.reports;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * What makes an App Builder page a report: {@code settings.pageType = "report"} and
 * the print settings under {@code settings.report}. Only reads the layout; the page itself stays an ordinary page.
 */
public final class ReportLayout {

    public static final String PAGE_TYPE = "report";
    public static final int MAX_PARAMETERS = 20;
    static final Pattern PARAMETER_NAME = Pattern.compile("[a-z][a-zA-Z0-9_]{0,39}");
    static final Set<String> PARAMETER_TYPES = Set.of("tenant", "period", "text", "number", "date", "select", "boolean");
    static final Set<String> PAPER = Set.of("A4", "A3", "Letter");
    static final Set<String> BLOCKS = Set.of("logo", "logo2", "title", "text", "period", "tenant", "pageNumber",
            "generatedAt", "confidentiality", "legal");

    private static final ObjectMapper JSON = new ObjectMapper();

    private ReportLayout() {
    }

    public static JsonNode parse(String layoutJson) {
        try {
            return layoutJson == null || layoutJson.isBlank() ? JSON.createObjectNode() : JSON.readTree(layoutJson);
        } catch (Exception e) {
            return JSON.createObjectNode();
        }
    }

    public static boolean isReport(JsonNode layout) {
        return layout != null && PAGE_TYPE.equals(layout.path("settings").path("pageType").asText(""));
    }

    /** {@code settings.report}; an empty object when absent (all defaults apply). */
    public static JsonNode settings(JsonNode layout) {
        JsonNode r = layout == null ? null : layout.path("settings").path("report");
        return r != null && r.isObject() ? r : JSON.createObjectNode();
    }

    public static List<JsonNode> parameters(JsonNode layout) {
        List<JsonNode> out = new ArrayList<>();
        settings(layout).path("parameters").forEach(out::add);
        return out;
    }

    public static String title(JsonNode layout, String pageName) {
        String t = settings(layout).path("title").asText("").trim();
        return t.isEmpty() ? (pageName == null ? "Report" : pageName) : t;
    }

    /** The short summary the report list shows: paper and parameter definitions. */
    public static ObjectNode summary(JsonNode layout) {
        JsonNode s = settings(layout);
        ObjectNode paper = JSON.createObjectNode();
        paper.put("size", s.path("paper").path("size").asText("A4"));
        paper.put("orientation", s.path("paper").path("orientation").asText("portrait"));
        ObjectNode out = JSON.createObjectNode();
        out.set("paper", paper);
        out.set("parameters", s.path("parameters").isArray() ? s.path("parameters") : JSON.createArrayNode());
        return out;
    }

    /** Structural problems of {@code settings.report} (the report check reports them as errors). */
    public static List<String> settingsProblems(JsonNode layout) {
        List<String> out = new ArrayList<>();
        JsonNode raw = layout == null ? null : layout.path("settings").get("report");
        if (raw == null || raw.isNull()) return out;
        if (!raw.isObject()) return List.of("settings.report must be an object");
        JsonNode v = raw.get("version");
        if (v != null && !(v.isInt() && v.asInt() == 1)) out.add("version must be 1");
        JsonNode paper = raw.path("paper");
        if (paper.has("size") && !PAPER.contains(paper.path("size").asText())) out.add("paper.size must be A4, A3 or Letter");
        if (paper.has("orientation") && !Set.of("portrait", "landscape").contains(paper.path("orientation").asText())) {
            out.add("paper.orientation must be portrait or landscape");
        }
        JsonNode margins = paper.path("margins");
        for (String side : List.of("top", "right", "bottom", "left")) {
            if (margins.has(side) && !(margins.get(side).isNumber() && margins.get(side).asDouble() >= 0 && margins.get(side).asDouble() <= 50)) {
                out.add("paper.margins." + side + " must be 0-50 mm");
            }
        }
        if (raw.has("firstPage") && !Set.of("normal", "cover").contains(raw.path("firstPage").asText())) {
            out.add("firstPage must be normal or cover");
        }
        for (String part : List.of("header", "footer")) {
            JsonNode p = raw.path(part);
            if (p.has("height") && !(p.get("height").isNumber() && p.get("height").asDouble() >= 0 && p.get("height").asDouble() <= 40)) {
                out.add(part + ".height must be 0-40 mm");
            }
            for (String slot : List.of("left", "center", "right")) {
                JsonNode blocks = p.path(slot);
                if (blocks.isMissingNode() || blocks.isNull()) continue;
                if (!blocks.isArray() || blocks.size() > 5) { out.add(part + "." + slot + " must be a list of at most 5 blocks"); continue; }
                for (JsonNode b : blocks) {
                    if (!BLOCKS.contains(b.path("type").asText(""))) out.add(part + "." + slot + ": unknown block \"" + b.path("type").asText("") + "\"");
                }
            }
        }
        JsonNode toc = raw.path("toc");
        if (toc.has("depth") && !(toc.get("depth").isInt() && toc.get("depth").asInt() >= 1 && toc.get("depth").asInt() <= 3)) {
            out.add("toc.depth must be 1-3");
        }
        JsonNode brand = raw.path("brand").path("profile");
        if (!brand.isMissingNode() && !brand.isNull() && !brand.asText("").matches("auto|[0-9a-fA-F-]{36}")) {
            out.add("brand.profile must be auto or a design uuid");
        }
        return out;
    }

    /** Problems of the parameter definitions: one entry per parameter name (or index) and problem. */
    public static List<String[]> parameterProblems(JsonNode layout) {
        List<String[]> out = new ArrayList<>();
        JsonNode list = settings(layout).get("parameters");
        if (list == null || list.isNull()) return out;
        if (!list.isArray()) { out.add(new String[]{"parameters", "must be a list"}); return out; }
        if (list.size() > MAX_PARAMETERS) out.add(new String[]{"parameters", "at most " + MAX_PARAMETERS + " parameters"});
        Set<String> names = new HashSet<>();
        int i = 0;
        for (JsonNode p : list) {
            String name = p.path("name").asText("");
            String where = name.isEmpty() ? "#" + i : name;
            if (!PARAMETER_NAME.matcher(name).matches()) out.add(new String[]{where, "name must match [a-z][a-zA-Z0-9_]{0,39}"});
            else if (!names.add(name)) out.add(new String[]{where, "name is used twice"});
            String type = p.path("type").asText("");
            if (!PARAMETER_TYPES.contains(type)) out.add(new String[]{where, "unknown type \"" + type + "\""});
            if ("select".equals(type)) {
                JsonNode options = p.path("options");
                if (!options.isArray() || options.isEmpty() || options.size() > 50) out.add(new String[]{where, "select needs 1-50 options"});
            }
            i++;
        }
        return out;
    }
}
