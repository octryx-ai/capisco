package ai.octryx.capisco.appbuilder.generate;

import ai.octryx.capisco.appbuilder.generate.GeneratePlanner.Column;
import ai.octryx.capisco.appbuilder.generate.GeneratePlanner.Dataset;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * What the wording already says, without a model.
 *
 * <p>Explicit cues ("per day", "average", "top 10", "list", a named column)
 * are taken literally; the decider only chooses between the options the rules
 * leave, and only among the options that fit (a sum needs a number).
 */
final class GenerateHints {

    private static final int F = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE | Pattern.UNICODE_CHARACTER_CLASS;

    private static final List<Map.Entry<String, Pattern>> AGG = List.of(
        Map.entry("avg", Pattern.compile("\\b(average|avg|mean)\\b", F)),
        Map.entry("distinct", Pattern.compile("\\b(different|distinct|unique)\\b", F)),
        Map.entry("max", Pattern.compile("\\b(largest|biggest|highest|max\\w*)\\b", F)),
        Map.entry("min", Pattern.compile("\\b(smallest|lowest|min\\w*)\\b", F)),
        Map.entry("sum", Pattern.compile("\\b(sum|volume|amount|revenue|total amount)\\b", F)),
        Map.entry("count", Pattern.compile("\\b(how many|number of|count)\\b", F)));
    private static final List<Map.Entry<String, Pattern>> GRAIN = List.of(
        Map.entry("hour", Pattern.compile("\\b(per hour|hourly)\\b", F)),
        Map.entry("day", Pattern.compile("\\b(per day|daily)\\b", F)),
        Map.entry("week", Pattern.compile("\\b(per week|weekly)\\b", F)),
        Map.entry("month", Pattern.compile("\\b(per month|monthly)\\b", F)));
    private static final List<Map.Entry<String, Pattern>> WIDGET = List.of(
        Map.entry("table", Pattern.compile("^(list|show (all|the))\\b|\\blist of\\b", F)),
        Map.entry("pie", Pattern.compile("\\b(share|split|proportion)\\b", F)),
        Map.entry("histogram", Pattern.compile("\\b(distribution|spread)\\b", F)));
    private static final Pattern BREAK = Pattern.compile("\\b(?:per|by|across)\\s+([\\p{L}_ ]+?)(?:,|$|\\s+and\\b)", F);
    private static final Pattern KPI = Pattern.compile("\\b(how many|total|number of)\\b", F);
    private static final Pattern TOP = Pattern.compile("\\btop\\s*\\d+", F);
    private static final Pattern WORD = Pattern.compile("[\\p{L}_]+", F);

    /**
     * Built-in bridge from everyday business words to the column names datasets
     * usually carry. Column descriptions and display names are matched as well,
     * so an admin can teach more by describing columns.
     */
    private static final Map<String, String> GLOSSARY = Map.ofEntries(
        Map.entry("revenue", "amount"), Map.entry("volume", "amount"), Map.entry("sales", "amount"),
        Map.entry("cost", "price"), Map.entry("duration", "duration"), Map.entry("quantity", "quantity"),
        Map.entry("shop", "store"), Map.entry("branch", "store"), Map.entry("nation", "country"),
        Map.entry("client", "customer"), Map.entry("purchase", "order"), Map.entry("item", "product"),
        Map.entry("vendor", "supplier"), Map.entry("staff", "employee"), Map.entry("state", "status"));

    private GenerateHints() {}

    /** Singular, lower case: "countries" -> "country", "orders" -> "order". */
    static String norm(String w) {
        String s = w.toLowerCase(Locale.ROOT).strip();
        if (s.length() > 4 && s.endsWith("ies")) return s.substring(0, s.length() - 3) + "y";
        if (s.length() > 3 && s.endsWith("s") && !s.endsWith("ss")) return s.substring(0, s.length() - 1);
        return s;
    }

    static Set<String> words(String text) {
        Set<String> out = new HashSet<>();
        Matcher m = WORD.matcher(text == null ? "" : text);
        while (m.find()) {
            String w = m.group().toLowerCase(Locale.ROOT);
            out.add(norm(GLOSSARY.getOrDefault(w, w)));
            for (String piece : w.split("_")) if (piece.length() > 2) out.add(norm(GLOSSARY.getOrDefault(piece, piece)));
        }
        return out;
    }

    /** Columns of the dataset the request names - by name part, or by a word of their display name / description head. */
    static List<Column> mentioned(String part, List<Column> cols) {
        Set<String> said = words(part);
        List<Column> hits = new ArrayList<>();
        for (Column c : cols) {
            Set<String> names = new HashSet<>();
            for (String piece : c.name().split("_")) if (piece.length() > 2) names.add(norm(piece));
            names.removeAll(Set.of("id", "at"));
            if (!Collections.disjoint(said, names)) hits.add(c);
        }
        return hits;
    }

    /**
     * The one dataset the wording points at, else null. Its name counts 2, a
     * column only it has counts 1 when named in full ("store") and 0.4
     * when only partly ("amount" in loss_amount) - so a partial hit never
     * outweighs a full one.
     */
    static Dataset dataset(String part, List<Dataset> datasets) {
        Set<String> said = words(part);
        Map<Dataset, Double> score = new LinkedHashMap<>();
        for (Dataset d : datasets) {
            double s = Collections.disjoint(said, words(d.name())) ? 0 : 2;
            for (Column c : mentioned(part, d.columns())) {
                boolean unique = datasets.stream().filter(o -> o != d)
                    .noneMatch(o -> o.columns().stream().anyMatch(oc -> oc.name().equals(c.name())));
                if (!unique) continue;
                Set<String> pieces = new HashSet<>();
                for (String piece : c.name().split("_")) if (piece.length() > 2) pieces.add(norm(piece));
                pieces.removeAll(Set.of("id", "at"));
                s += said.containsAll(pieces) ? 1.0 : 0.4;
            }
            score.put(d, s);
        }
        double best = score.values().stream().max(Double::compare).orElse(0.0);
        List<Dataset> winners = score.entrySet().stream().filter(e -> e.getValue() == best).map(Map.Entry::getKey).toList();
        return best > 0 && winners.size() == 1 ? winners.get(0) : null;
    }

    /** Choices fixed by the wording: widget, measure, aggregation, dimension, grain. */
    static Map<String, String> fixed(String part, List<Column> cols) {
        String low = part.toLowerCase(Locale.ROOT);
        Map<String, String> h = new LinkedHashMap<>();
        first(AGG, low).ifPresent(a -> h.put("aggregation", a));
        first(GRAIN, low).ifPresent(g -> { h.put("grain", g); h.put("widget", "line"); });
        first(WIDGET, low).ifPresent(w -> h.put("widget", w));
        Matcher m = BREAK.matcher(low);
        if (m.find() && !"line".equals(h.get("widget"))) {
            Set<String> target = words(m.group(1));
            for (Column c : cols) {
                if (!"category".equals(c.type())) continue;
                Set<String> names = new HashSet<>();
                for (String piece : c.name().split("_")) names.add(norm(piece));
                if (!Collections.disjoint(target, names)) { h.put("dimension", c.name()); break; }
            }
            h.putIfAbsent("widget", "bar");
        }
        if (TOP.matcher(low).find()) h.putIfAbsent("widget", "bar");

        List<Column> named = mentioned(part, cols);
        List<Column> numbers = named.stream().filter(c -> "number".equals(c.type())).toList();
        List<Column> categories = named.stream().filter(c -> "category".equals(c.type())).toList();
        String agg = h.get("aggregation");
        if ("distinct".equals(agg) && !categories.isEmpty()) {
            h.put("measure", categories.get(0).name());
        } else if (!numbers.isEmpty() && !"count".equals(agg)) {
            h.put("measure", numbers.get(0).name());
            h.putIfAbsent("aggregation", "sum");
        } else if (agg == null && numbers.isEmpty()) {
            h.put("measure", "*");
            h.put("aggregation", "count");
        }
        if ("count".equals(h.get("aggregation"))) h.put("measure", "*");

        String w = h.get("widget");
        if ("line".equals(w)) {
            cols.stream().filter(c -> "time".equals(c.type()))
                .filter(c -> named.contains(c)).findFirst()
                .or(() -> cols.stream().filter(c -> "time".equals(c.type())).findFirst())
                .ifPresent(c -> h.put("dimension", c.name()));
        }
        if ((w == null || "bar".equals(w) || "pie".equals(w)) && !h.containsKey("dimension")) {
            categories.stream().filter(c -> !c.name().equals(h.get("measure"))).findFirst().ifPresent(c -> {
                h.put("dimension", c.name());
                h.putIfAbsent("widget", "bar");
            });
        }
        // "How many …", "total …", "average …" without any breakdown: one number.
        if (!h.containsKey("widget") && !h.containsKey("dimension") && !h.containsKey("grain")
            && (h.containsKey("aggregation") && !"count".equals(h.get("aggregation")) && h.containsKey("measure") || KPI.matcher(low).find())) {
            h.put("widget", "kpi");
        }
        String widget = h.get("widget");
        if ("kpi".equals(widget) || "table".equals(widget) || "histogram".equals(widget)) h.put("dimension", "-");
        if (widget != null && !"line".equals(widget)) h.put("grain", "none");
        return h;
    }

    private static Optional<String> first(List<Map.Entry<String, Pattern>> rules, String text) {
        for (Map.Entry<String, Pattern> r : rules) if (r.getValue().matcher(text).find()) return Optional.of(r.getKey());
        return Optional.empty();
    }
}
