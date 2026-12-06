package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ai.octryx.capisco.appbuilder.controller.AppBuilderPageController;
import ai.octryx.capisco.appbuilder.controller.StaticPageCheckController;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.mcp.tool.McpToolFactory.*;

/** App Builder pages: read, check, build drafts, publish. Every change is a draft until publish_page. */
@Configuration
public class PageTools {

    private final AppBuilderPageController pages;
    private final StaticPageCheckController check;
    private final AppBuilderPageRepository repo;
    private final AppBuilderPageAccessService access;
    private final ai.octryx.capisco.mcp.McpSettings settings;

    /** The page under the public URL of this installation (never the MCP host). */
    String viewUrl(long pageId) {
        return settings.appUrl() + "/appbuilder/" + pageId + "/view";
    }

    public PageTools(@Lazy AppBuilderPageController pages, @Lazy StaticPageCheckController check, AppBuilderPageRepository repo,
                     AppBuilderPageAccessService access, ai.octryx.capisco.mcp.McpSettings settings) {
        this.settings = settings;
        this.pages = pages;
        this.check = check;
        this.repo = repo;
        this.access = access;
    }

    // ------------------------------------------------------------- helpers

    /** The draft (or published) layout with its version - the version is what a later save must name. */
    Map<String, Object> load(long id, boolean published) {
        Map<String, Object> r = map(body(pages.getPageLayout(id, published)));
        Object raw = r.get("layoutJson");
        try {
            r.put("layout", raw instanceof String s ? JSON.readTree(s) : JSON.valueToTree(raw));
        } catch (Exception e) {
            throw new IllegalStateException("The stored layout is not valid JSON.");
        }
        r.remove("layoutJson");
        return r;
    }

    private Map<String, Object> save(long id, JsonNode layout, int baseVersion, String comment) {
        String json;
        try {
            json = JSON.writeValueAsString(layout);
        } catch (Exception e) {
            throw new IllegalArgumentException("The layout cannot be written as JSON.");
        }
        Map<String, Object> saved = map(body(pages.savePageLayout(id, json, "mcp", comment == null ? "via MCP" : comment, "en", baseVersion)));
        Map<String, Object> out = new LinkedHashMap<>(saved);
        out.put("nextBaseVersion", saved.get("minorVersion"));
        out.put("draftUrl", viewUrl(id));
        out.put("hint", "Saved as a draft. Run check_page, then give the user draftUrl (public URL of this installation) to look at "
                + "it in the builder, then publish_page after their yes.");
        return out;
    }

    private ai.octryx.capisco.workflow.controller.WorkflowController workflows;

    @org.springframework.beans.factory.annotation.Autowired
    void setWorkflows(@Lazy ai.octryx.capisco.workflow.controller.WorkflowController workflows) {
        this.workflows = workflows;
    }

    /** The static page check plus what only the server knows: started workflows that do not exist. */
    Map<String, Object> fullCheck(long id) {
        Map<String, Object> report = new LinkedHashMap<>(map(body(check.check(id))));
        JsonNode layout = (JsonNode) load(id, false).get("layout");
        java.util.Set<String> known = new java.util.HashSet<>();
        Object list = body(workflows.getAllWorkflows(null));
        if (list instanceof List<?> l) for (Object w : l) {
            Map<String, Object> m = map(w);
            if (m.get("name") != null) known.add(String.valueOf(m.get("name")));
        }
        List<Map<String, Object>> missing = new ArrayList<>();
        for (String name : PageLayoutOps.workflowNames(layout)) {
            if (!known.contains(name)) missing.add(Map.of("rule", "workflowMissing", "severity", "error",
                    "message", "The page starts the workflow \"" + name + "\", which does not exist on this installation."));
        }
        report.put("workflowFindings", missing);
        return report;
    }

    // ------------------------------------------------------------- tools

    @Bean McpTool listPages() {
        return read("list_pages", "List pages", "All App Builder pages you may view: id, name, design, application, published and "
                        + "draft version. Use the id with get_page.",
                schema(props("nameContains", str("Optional filter on the page name (case-insensitive)"))),
                a -> {
                    String f = optText(a, "nameContains");
                    return access.filterViewable(repo.findAll()).stream()
                            .filter(p -> f == null || (p.getName() != null && p.getName().toLowerCase().contains(f.toLowerCase())))
                            .sorted(Comparator.comparing(AppBuilderPage::getId))
                            .map(p -> {
                                Map<String, Object> m = new LinkedHashMap<>();
                                m.put("id", p.getId());
                                m.put("name", p.getName());
                                m.put("design", p.getDesignId());
                                m.put("applicationId", p.getApplicationId());
                                m.put("published", p.getActiveVersion() != null);
                                m.put("viewUrl", viewUrl(p.getId()));
                                return m;
                            }).toList();
                });
    }

    @Bean McpTool getPage() {
        return read("get_page", "Read a page", "One page: its layout (draft unless published=true), an outline of containers, "
                        + "components and queries, and its version. Pass that version as baseVersion when you change the page.",
                schema(props("pageId", num("Page id"), "published", bool("Read the published version instead of the draft"),
                        "outlineOnly", bool("Return only the outline (smaller)")), "pageId"),
                a -> {
                    long pageId = id(a, "pageId");
                    Map<String, Object> r = load(pageId, a.path("published").asBoolean(false));
                    JsonNode layout = (JsonNode) r.get("layout");
                    r.put("outline", PageLayoutOps.outline(layout));
                    if (a.path("outlineOnly").asBoolean(false)) r.remove("layout");
                    else r.put("layout", plain(layout));
                    r.put("baseVersion", r.get("version"));
                    r.put("viewUrl", viewUrl(pageId));
                    return r;
                });
    }

    @Bean McpTool pageRevisions() {
        return read("page_revisions", "Page versions", "The saved versions of a page (drafts 0.n, published n.0) with author and comment.",
                schema(props("pageId", num("Page id")), "pageId"), a -> body(pages.listRevisions(id(a, "pageId"))));
    }

    @Bean McpTool checkPage() {
        return read("check_page", "Check a page", "The App Builder's page check on the current draft: placeholders without a source, "
                        + "tiles without query or content, columns the query does not return, missing field mappings, links to missing "
                        + "or unpublished pages, raw headings, missing translations, unreachable pages, and workflows the page "
                        + "starts that do not exist (workflowFindings). Fix every 'error' before publishing; 'hint' is advice "
                        + "(a button navigateTo is not counted as a link yet). Then run each query with test_query.",
                schema(props("pageId", num("Page id")), "pageId"), a -> fullCheck(id(a, "pageId")));
    }

    @Bean McpTool createPage() {
        return change("create_page", "Create a page", "A new, empty page (you become its owner). Give it its first layout with "
                        + "save_page_layout (baseVersion 0); change it afterwards with update_page.",
                schema(props("name", str("Page name as users will see it"), "design", str("Design (page group); default \"1\""),
                        "applicationId", num("Optional application the page belongs to")), "name"),
                a -> {
                    Map<String, Object> b = new LinkedHashMap<>();
                    b.put("name", text(a, "name"));
                    if (a.has("applicationId")) b.put("applicationId", a.get("applicationId").asLong());
                    Map<String, Object> created = new LinkedHashMap<>(map(body(pages.createPage(a.path("design").asText("1"), b))));
                    if (created.get("id") instanceof Number n) created.put("viewUrl", viewUrl(n.longValue()));
                    created.put("baseVersion", 0);
                    return created;
                });
    }

    @Bean McpTool updatePage() {
        return change("update_page", "Change a page draft", "Targeted changes to the draft, applied in order and saved as one new draft. "
                        + "Operations: add_component {containerId, component}, update_component {componentId, set?, setProperties?} "
                        + "(null removes a key), remove_component {componentId}, add_container {container, index?}, update_container "
                        + "{containerId, set}, remove_container {containerId}, upsert_query {query} (by name), remove_query {name}, "
                        + "set_settings {settings}. baseVersion is the version from get_page; if someone saved in between, the save "
                        + "is refused - read the page again. Look up widget properties with describe_widget first.",
                schema(props("pageId", num("Page id"), "baseVersion", num("The version get_page returned"),
                        "operations", arr("Operations in order", obj("One operation, see the description")),
                        "comment", str("Short note for the version history")), "pageId", "baseVersion", "operations"),
                a -> {
                    long id = id(a, "pageId");
                    Map<String, Object> current = load(id, false);
                    ObjectNode layout = ((JsonNode) current.get("layout")).deepCopy();
                    PageLayoutOps.apply(layout, a.get("operations"));
                    return save(id, layout, (int) id(a, "baseVersion"), optText(a, "comment"));
                });
    }

    @Bean McpTool savePageLayout() {
        return change("save_page_layout", "Save a whole layout", "Saves a complete layout as a new draft (for new pages or large "
                        + "rebuilds; prefer update_page for changes). Keep keys you do not know - the layout is stored as given. "
                        + "baseVersion as for update_page (0 for a new, empty page).",
                schema(props("pageId", num("Page id"), "baseVersion", num("The version get_page returned"),
                        "layout", obj("The layout: {settings, queries, containers}"), "comment", str("Short note")),
                        "pageId", "baseVersion", "layout"),
                a -> save(id(a, "pageId"), a.get("layout"), (int) id(a, "baseVersion"), optText(a, "comment")));
    }

    @Bean McpTool publishPage() {
        return change("publish_page", "Publish a page", "Publishes the current draft. Refused while check_page reports an error. Ask "
                        + "the user first - name the installation and the page - and pass userConfirmed=true only after a clear yes.",
                schema(props("pageId", num("Page id"), "userConfirmed", CONFIRMED), "pageId", "userConfirmed"),
                a -> {
                    long id = id(a, "pageId");
                    requireConfirmed(a, "publishing page " + id);
                    JsonNode f = JSON.valueToTree(fullCheck(id));
                    List<String> errors = new ArrayList<>();
                    for (String part : List.of("findings", "workflowFindings")) {
                        for (JsonNode x : f.path(part)) {
                            if ("error".equals(x.path("severity").asText())) errors.add(x.path("message").asText(x.toString()));
                        }
                    }
                    if (!errors.isEmpty()) {
                        throw new IllegalArgumentException("Not published: the page check reports " + errors.size() + " error(s): "
                                + String.join(" | ", errors.subList(0, Math.min(5, errors.size()))));
                    }
                    return body(pages.publishDraft(id, "mcp"));
                });
    }

    @Bean McpTool restoreRevision() {
        return change("restore_revision", "Restore a version", "Takes an older version back as a new draft (nothing is lost; publish "
                        + "it afterwards if wanted).",
                schema(props("pageId", num("Page id"), "major", num("Major version (0 for drafts)"), "minor", num("Minor version")),
                        "pageId", "major", "minor"),
                a -> body(pages.restoreRevision(id(a, "pageId"), (int) id(a, "major"), (int) id(a, "minor"), "mcp")));
    }

    @Bean McpTool deletePage() {
        return destroy("delete_page", "Delete a page", "Deletes a page with all its versions - cannot be undone. Only after the user "
                        + "explicitly confirmed deleting exactly this page; pass its exact name as confirmName.",
                schema(props("pageId", num("Page id"), "confirmName", str("The page's exact name"), "userConfirmed", CONFIRMED),
                        "pageId", "confirmName", "userConfirmed"),
                a -> {
                    long id = id(a, "pageId");
                    requireConfirmed(a, "deleting page " + id);
                    AppBuilderPage p = repo.findById(id).orElseThrow(() -> new IllegalArgumentException("No page " + id + "."));
                    if (!text(a, "confirmName").equals(p.getName())) {
                        throw new IllegalArgumentException("Not deleted: confirmName does not match the page's name \"" + p.getName() + "\".");
                    }
                    body(pages.deletePage(id));
                    return Map.of("deleted", id, "name", p.getName());
                });
    }
}
