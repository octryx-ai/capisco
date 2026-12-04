package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;

/**
 * Static page check on the server, a rule-for-rule port of pageCheckStatic.ts verified by shared vectors. Pure: the
 * same layout and {@link PageCheckContext} always give the same findings.
 */
public final class PageCheck {

    private PageCheck() {
    }

    /**
     * Checks a layout given as JSON text.
     *
     * @throws IllegalArgumentException when the text is not JSON - the caller decides whether that is a finding (an
     *                                  API client sent garbage) or treated as an empty page (as the builder does)
     */
    public static List<Finding> check(String layoutJson, PageCheckContext context) {
        JsonNode layout;
        try {
            layout = Js.parse(layoutJson == null ? "" : layoutJson);
        } catch (Exception notJson) {
            throw new IllegalArgumentException("The layout is not valid JSON: " + notJson.getMessage(), notJson);
        }
        return check(layout, context);
    }

    /**
     * Checks a parsed layout; anything that is not a JSON object (null, a string, an array) has nothing to check.
     *
     * @param context what is known outside the layout; null = nothing, then only the layout-only rules run
     */
    public static List<Finding> check(JsonNode layout, PageCheckContext context) {
        if (!Js.isObject(layout)) return List.of();
        CheckInput in = CheckInput.of(layout, context == null ? PageCheckContext.NONE : context);
        List<Finding> findings = new ArrayList<>();

        // The order is the builder's order - the report reads the same on both sides.
        QueryTextRules.placeholders(in, findings);
        QueryTextRules.template(in, findings);
        DataSourceRules.tileWithoutQuery(in, findings);
        FieldMappingRule.check(in, findings);
        GridColumnRules.columnsWithoutData(in, findings);
        DataSourceRules.tileWithoutContent(in, findings);
        SelectionRule.check(in, findings);
        LinkRules.linkFields(in, findings);
        GridColumnRules.rawHeadings(in, findings);
        LinkRules.linkTargets(in, findings);
        TranslationRule.check(in, findings);
        AccessRule.check(in, findings);
        DrawerRule.check(in, findings);

        return List.copyOf(findings);
    }

    /** Does a menu entry lead to this page? (Exposed for whoever gathers the context.) */
    public static boolean menuLeadsTo(PageCheckContext.PageInfo page, List<String> menuPaths) {
        return AccessRule.menuLeadsTo(page, menuPaths);
    }

    public static long errors(List<Finding> findings) {
        return findings.stream().filter(f -> Finding.ERROR.equals(f.severity())).count();
    }

    public static long hints(List<Finding> findings) {
        return findings.stream().filter(f -> Finding.HINT.equals(f.severity())).count();
    }
}
