package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;

import static java.util.Map.entry;

/**
 * {@code fieldMappingMissing}: a tile with a query that stays empty because its field names point at nothing. {@link
 * #NEEDS} mirrors FIELD_NEEDS in pageCheckStatic.ts.
 */
final class FieldMappingRule {

    private FieldMappingRule() {
    }

    /**
     * What a tile needs in terms of field names.
     *
     * @param groups    alternative constructions - the tile computes when ONE group is complete (roc and confusion
     *                  compute from raw data OR from pre-computed numbers)
     * @param defaults  what the module substitutes when the property is left empty - the field names of its sample
     *                  data, which against a real query almost never match, and that is what makes them findable
     * @param lists     properties holding several comma-separated field names
     * @param notEqual  two properties that must not name the same field (the flow diagram skips self-references
     *                  row by row - nothing is left)
     * @param notNeeded the tile gets its data elsewhere and does not need the fields
     */
    private record Need(List<List<String>> groups, Map<String, String> defaults, Set<String> lists,
                        List<String> notEqual, Predicate<JsonNode> notNeeded) {

        static Need of(List<List<String>> groups, Map<String, String> defaults) {
            return new Need(groups, defaults, Set.of(), List.of(), props -> false);
        }

        Need listing(String... properties) {
            return new Need(groups, defaults, Set.of(properties), notEqual, notNeeded);
        }

        Need distinct(String a, String b) {
            return new Need(groups, defaults, lists, List.of(a, b), notNeeded);
        }

        Need unless(Predicate<JsonNode> condition) {
            return new Need(groups, defaults, lists, notEqual, condition);
        }
    }

    private static final Map<String, Need> NEEDS = Map.ofEntries(
            // Edge lists: without source, target and a positive value no edge is drawn.
            entry("sankey", Need.of(List.of(List.of("sourceField", "targetField", "valueField")),
                    Map.of("sourceField", "source", "targetField", "target", "valueField", "amount"))
                    .distinct("sourceField", "targetField")),
            entry("chord", Need.of(List.of(List.of("sourceField", "targetField", "valueField")),
                    Map.of("sourceField", "source", "targetField", "target", "valueField", "amount"))),
            // The relationship view can evaluate a graph response (format=agtype) instead of an edge list.
            entry("graph", Need.of(List.of(List.of("sourceField", "targetField")),
                    Map.of("sourceField", "source", "targetField", "target"))
                    .unless(p -> "agtype".equals(Js.text(p.get("format"))))),

            // Value tiles: without the value field every row is unusable.
            entry("boxplot", Need.of(List.of(List.of("valueField")), Map.of("valueField", "duration"))),
            entry("histogram", Need.of(List.of(List.of("valueField")), Map.of("valueField", "amount"))),
            entry("sparkline", Need.of(List.of(List.of("valueField")), Map.of("valueField", "value"))),
            entry("wordcloud", Need.of(List.of(List.of("textField")), Map.of("textField", "term"))),
            entry("treemap", Need.of(List.of(List.of("labelField", "valueField")),
                    Map.of("labelField", "name", "valueField", "value"))),
            entry("waterfall", Need.of(List.of(List.of("labelField", "valueField")),
                    Map.of("labelField", "step", "valueField", "value"))),
            entry("heatmap", Need.of(List.of(List.of("xField", "yField", "valueField")),
                    Map.of("xField", "time_window", "yField", "day", "valueField", "amount"))),
            entry("scatter", Need.of(List.of(List.of("xField", "yField")), Map.of("xField", "amount", "yField", "value"))),
            entry("statetimeline", Need.of(List.of(List.of("entityField", "stateField", "timeField")),
                    Map.of("entityField", "ticket_id", "stateField", "status", "timeField", "timestamp"))),
            entry("geomap", Need.of(List.of(List.of("latField", "lonField")), Map.of("latField", "lat", "lonField", "lon"))),
            entry("tree", Need.of(List.of(List.of("idField", "parentField")),
                    Map.of("idField", "id", "parentField", "parent_id"))),
            entry("radar", Need.of(List.of(List.of("axisField", "valueFields")),
                    Map.of("axisField", "feature", "valueFields", "product_a,product_b")).listing("valueFields")),
            entry("parcoords", Need.of(List.of(List.of("valueFields")),
                    Map.of("valueFields", "value,amount,age_days,count")).listing("valueFields")),

            // Without a default: these modules say so themselves at runtime ("fields missing").
            entry("confusion", Need.of(List.of(List.of("labelField", "scoreField"),
                    List.of("tpField", "fpField", "fnField", "tnField")), Map.of())),
            entry("roc", Need.of(List.of(List.of("labelField", "scoreField"), List.of("fprField", "tprField")), Map.of())),
            // The funnel takes fixed stages when any are configured; only otherwise does it read the rows.
            entry("funnel", Need.of(List.of(List.of("labelField", "valueField")), Map.of())
                    .unless(p -> Js.text(p.get("stages")) != null)));

    /** The field names behind a property - the configured one or the module's default. */
    private static List<String> fieldNames(Need need, JsonNode props, String property) {
        String raw = Js.text(props.get(property));
        if (raw == null) raw = need.defaults().get(property);
        if (raw == null) return List.of();
        if (!need.lists().contains(property)) return List.of(raw);
        List<String> names = new ArrayList<>();
        for (String s : raw.split(",", -1)) {
            String t = Js.trim(s);
            if (!t.isEmpty()) names.add(t);
        }
        return names;
    }

    /**
     * Two statements, both with evidence: no construction is complete (the module then does not compute at all), or
     * a field name in use is not in the query's select list - the latter only when that list could be read IN FULL.
     */
    static void check(CheckInput in, List<Finding> out) {
        for (Tile k : in.tiles()) {
            Need need = NEEDS.get(k.type());
            if (need == null || need.notNeeded().test(k.props())) continue;

            String sql = in.queryOf(k);
            if (sql == null) continue;

            // Which construction is meant? The complete one; if none is, the one that got furthest - otherwise the
            // rule would always name the other construction for roc.
            List<List<String>> missingPerGroup = new ArrayList<>();
            for (List<String> group : need.groups()) {
                List<String> missing = new ArrayList<>();
                for (String property : group) if (fieldNames(need, k.props(), property).isEmpty()) missing.add(property);
                missingPerGroup.add(missing);
            }
            int complete = -1;
            for (int i = 0; i < missingPerGroup.size() && complete < 0; i++) {
                if (missingPerGroup.get(i).isEmpty()) complete = i;
            }

            if (complete < 0) {
                List<String> closest = missingPerGroup.get(0);
                for (List<String> m : missingPerGroup) if (m.size() < closest.size()) closest = m;
                out.add(Finding.forTile("fieldMappingMissing", Finding.ERROR, "fieldMissing:" + k.path(),
                        "pageCheck.static.fieldNotSet",
                        Finding.values("tile", k.name(), "type", k.type(), "fields", String.join(", ", closest)), k));
                continue;
            }

            // Source = target: every row is a self-reference and gets skipped.
            if (!need.notEqual().isEmpty()) {
                String a = need.notEqual().get(0);
                String b = need.notEqual().get(1);
                List<String> left = fieldNames(need, k.props(), a);
                List<String> right = fieldNames(need, k.props(), b);
                if (!left.isEmpty() && !right.isEmpty() && left.get(0).equals(right.get(0))) {
                    out.add(Finding.forTile("fieldMappingMissing", Finding.ERROR, "fieldSame:" + k.path(),
                            "pageCheck.static.fieldSourceEqualsTarget",
                            Finding.values("tile", k.name(), "field", left.get(0), "source", a, "target", b), k));
                }
            }

            SqlColumns.Select select = SqlColumns.of(sql);
            if (!select.complete()) continue;
            Set<String> missing = new LinkedHashSet<>();
            for (String property : need.groups().get(complete)) {
                for (String field : fieldNames(need, k.props(), property)) {
                    if (select.columns().contains(Js.lower(field))) continue;
                    missing.add(field);
                }
            }
            if (missing.isEmpty()) continue;
            out.add(Finding.forTile("fieldMappingMissing", Finding.ERROR, "fieldUnknown:" + k.path(),
                    "pageCheck.static.fieldNotInQuery",
                    Finding.values("tile", k.name(), "type", k.type(), "fields", String.join(", ", missing)), k));
        }
    }
}
