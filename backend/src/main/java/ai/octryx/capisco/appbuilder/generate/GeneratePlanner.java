package ai.octryx.capisco.appbuilder.generate;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Dashboard from a description: the decider only chooses from lists built from visible metadata, and SQL is assembled
 * from those choices. Pure (the {@link Decider} is passed in), so the decision path is testable.
 */
public final class GeneratePlanner {

    /** Below this confidence a choice is shown as a question instead of silently taken. */
    public static final double CONFIDENT = 0.9;
    public static final int MAX_PROMPT = 1000;
    public static final int MAX_TILES = 8;

    public record Column(String name, String type, String description) {}

    /** {@code source} is the FROM target: a table name or an embedded dataset query. */
    public record Dataset(String id, String name, String description, String source, String dialect, List<Column> columns) {}

    public record Answer(String choice, double confidence, Map<String, Double> probabilities) {}

    public interface Decider {
        Map<String, Answer> ask(String state, Map<String, Map<String, Object>> questions);
    }

    public record Decision(
            String id,
            String label,
            String choice,
            String choiceLabel,
            double confidence,
            List<Map<String, Object>> alternatives,
            String reason) {}

    public record Question(String id, String text, List<Map<String, String>> options) {}

    public record Result(String status, String title, List<Decision> decisions, List<Question> questions,
                         Map<String, Object> plan, Map<String, Long> timings) {}

    static final Map<String, String> WIDGETS = linked(
        "kpi", "A single big number (one total, count or average, no breakdown)",
        "line", "Line chart: a measure over time (per day, week, month, trend)",
        "bar", "Bar chart: compare a measure across categories (per product, per country, top N)",
        "pie", "Donut chart: share of a whole split into a few categories",
        "table", "Table / list of individual rows (show the orders, list the tickets)",
        "heatmap", "Heatmap: a measure across two categories or day x hour",
        "histogram", "Distribution of one numeric value (spread, buckets)");
    static final Map<String, String> AGGS = linked(
        "count", "number of rows", "sum", "total / sum", "avg", "average / mean",
        "max", "maximum", "min", "minimum", "distinct", "number of different values");
    static final Map<String, String> GRAINS = linked(
        "none", "no time breakdown", "hour", "per hour", "day", "per day / daily",
        "week", "per week / weekly", "month", "per month / monthly");

    private static final Pattern SPLIT = Pattern.compile(
        "\\s*(?:;|,(?!\\s*top\\b)|\\band\\b|\\bplus\\b)\\s*", Pattern.CASE_INSENSITIVE);
    private static final Pattern TOP_ONLY = Pattern.compile("(?i)(top|the best)\\s*\\d+");
    private static final Pattern TOP_N =
            Pattern.compile("(?i)\\b(?:top|the best|largest)\\s*(\\d{1,3})\\b");
    private static final Pattern IDENT = Pattern.compile("[A-Za-z_][A-Za-z0-9_]{0,62}");

    private final Decider decider;

    public GeneratePlanner(Decider decider) { this.decider = decider; }

    /** Splits a request into the single visualisations it asks for. */
    public static List<String> split(String prompt) {
        List<String> merged = new ArrayList<>();
        for (String part : SPLIT.split(prompt.trim())) {
            String p = part.trim();
            if (p.isEmpty()) continue;
            if (!merged.isEmpty() && TOP_ONLY.matcher(p).matches()) {
                merged.set(merged.size() - 1, merged.get(merged.size() - 1) + ", " + p);
            } else {
                merged.add(p);
            }
        }
        return merged;
    }

    public Result propose(String prompt, List<Dataset> datasets, Map<String, String> answers) {
        long start = System.nanoTime();
        String text = prompt == null ? "" : prompt.strip();
        if (text.isEmpty() || text.length() > MAX_PROMPT)
            throw new IllegalArgumentException("generate.invalidPrompt");
        Map<String, String> given = answers == null ? Map.of() : answers;
        List<Dataset> usable = datasets.stream().filter(d -> d.columns().stream().anyMatch(c -> IDENT.matcher(c.name()).matches())).toList();
        if (usable.isEmpty()) {
            return new Result(
                    "unsupported",
                    null,
                    List.of(),
                    List.of(
                            new Question(
                                    "noDataset",
                                    "No dataset is available to you. Ask an administrator to share"
                                        + " one.",
                                    List.of())),
                    null,
                    Map.of("decideMs", 0L));
        }

        List<String> parts = split(text);
        if (parts.size() > MAX_TILES) parts = parts.subList(0, MAX_TILES);
        List<Decision> decisions = new ArrayList<>();
        List<Question> questions = new ArrayList<>();
        List<Map<String, Object>> tiles = new ArrayList<>();
        int index = 0;
        for (String part : parts) {
            index++;
            String p = "p" + index;
            // 1) Which dataset? The wording first (its name, columns only it has), else the model.
            Dataset named = GenerateHints.dataset(part, usable);
            Answer dsAnswer;
            if (named != null) {
                dsAnswer = new Answer(named.id(), 1.0, Map.of(named.id(), 1.0));
            } else if (usable.size() == 1) {
                dsAnswer = new Answer(usable.get(0).id(), 1.0, Map.of(usable.get(0).id(), 1.0));
            } else {
                Map<String, Object> options = new LinkedHashMap<>();
                for (Dataset d : usable)
                    options.put(
                            d.id(),
                            d.name()
                                    + (d.description() == null || d.description().isBlank()
                                            ? ""
                                            : " - " + d.description()));
                Map<String, Map<String, Object>> q1 = new LinkedHashMap<>();
                q1.put(
                        "dataset",
                        Map.of(
                                "type",
                                "choice",
                                "instructions",
                                "Which dataset answers this dashboard request?",
                                "criteria",
                                options));
                if (parts.size() == 1)
                    q1.put(
                            "isData",
                            Map.of(
                                    "type",
                                    "noul",
                                    "instructions",
                                    "Does this ask to show data (a number, chart or table)?"));
                Map<String, Answer> a1 = decider.ask("Dashboard request: " + part, q1);
                if (a1.get("isData") != null && a1.get("isData").confidence() < 0.5) {
                    return new Result(
                            "unsupported",
                            null,
                            List.of(),
                            List.of(
                                    new Question(
                                            "notData",
                                            "This does not look like a request for data. Describe"
                                                + " what to show, e.g. \"open tickets per day\".",
                                            List.of())),
                            null,
                            Map.of("decideMs", ms(start)));
                }
                dsAnswer = a1.get("dataset");
            }
            dsAnswer = override(dsAnswer, given.get(p + ".dataset"));
            String dsId = dsAnswer.choice();
            Dataset ds = usable.stream().filter(d -> d.id().equals(dsId)).findFirst().orElse(usable.get(0));
            record(
                    decisions,
                    questions,
                    p + ".dataset",
                    "Dataset for \u201c" + part + "\u201d",
                    dsAnswer,
                    labels(usable),
                    named != null ? "Named in your request" : null);

            // 2) What to show from it: rules for what the wording says, the model for the rest.
            List<Column> cols = ds.columns().stream().filter(c -> IDENT.matcher(c.name()).matches()).toList();
            Map<String, String> fixed = GenerateHints.fixed(part, cols);
            Map<String, Object> measures = new LinkedHashMap<>();
            measures.put("*", "count of rows (how many)");
            Map<String, Object> dims = new LinkedHashMap<>();
            dims.put("-", "no breakdown");
            StringBuilder state =
                    new StringBuilder("Dashboard request: ")
                            .append(part)
                            .append("\nDataset: ")
                            .append(ds.name())
                            .append(ds.description() == null ? "" : " - " + ds.description())
                            .append("\nColumns:\n");
            for (Column c : cols) {
                String desc =
                        c.description() == null || c.description().isBlank()
                                ? c.type()
                                : c.type() + ", " + c.description();
                state.append("- ").append(c.name()).append(": ").append(desc).append('\n');
                if (!"time".equals(c.type())) measures.put(c.name(), desc);
                if ("time".equals(c.type()) || "category".equals(c.type())) dims.put(c.name(), desc);
            }
            String fixedAgg = fixed.get("aggregation");
            if (Set.of("sum", "avg", "max", "min").contains(String.valueOf(fixedAgg))
                    && !fixed.containsKey("measure")) {
                Map<String, Object> numbers = new LinkedHashMap<>();
                cols.stream().filter(c -> "number".equals(c.type())).forEach(c -> numbers.put(c.name(), measures.get(c.name())));
                if (numbers.size() == 1) fixed.put("measure", numbers.keySet().iterator().next());
                else if (numbers.size() > 1) { measures.clear(); measures.putAll(numbers); }
            }
            String fixedWidget = fixed.get("widget");
            if (("bar".equals(fixedWidget) || "pie".equals(fixedWidget))
                    && !fixed.containsKey("dimension")) {
                dims.remove("-");
                cols.stream().filter(c -> "time".equals(c.type())).forEach(c -> dims.remove(c.name()));
            }
            Map<String, Map<String, Object>> q2 = new LinkedHashMap<>();
            q2.put(
                    "widget",
                    Map.of(
                            "type",
                            "choice",
                            "instructions",
                            "Which visualization fits the request best?",
                            "criteria",
                            WIDGETS));
            q2.put(
                    "measure",
                    Map.of(
                            "type",
                            "choice",
                            "instructions",
                            "Which column is measured (or count of rows)?",
                            "criteria",
                            measures));
            q2.put(
                    "aggregation",
                    Map.of(
                            "type",
                            "choice",
                            "instructions",
                            "How is the measure aggregated?",
                            "criteria",
                            AGGS));
            q2.put(
                    "dimension",
                    Map.of(
                            "type",
                            "choice",
                            "instructions",
                            "By which column is the result broken down or plotted along (time axis"
                                + " or categories)?",
                            "criteria",
                            dims));
            q2.put(
                    "grain",
                    Map.of(
                            "type",
                            "choice",
                            "instructions",
                            "Which time granularity does the request ask for?",
                            "criteria",
                            GRAINS));
            Map<String, Map<String, Object>> open = new LinkedHashMap<>();
            Map<String, Answer> chosen = new LinkedHashMap<>();
            q2.forEach(
                    (k, q) -> {
                        Map<?, ?> criteria = (Map<?, ?>) q.get("criteria");
                        if (fixed.containsKey(k))
                            chosen.put(k, new Answer(fixed.get(k), 1.0, Map.of(fixed.get(k), 1.0)));
                        else if (criteria.size() == 1) {
                            String only = String.valueOf(criteria.keySet().iterator().next());
                            chosen.put(k, new Answer(only, 1.0, Map.of(only, 1.0)));
                        } else if (!criteria.isEmpty()) open.put(k, q);
                        else chosen.put(k, new Answer("-", 1.0, Map.of("-", 1.0)));
                    });
            if (!open.isEmpty()) chosen.putAll(decider.ask(state.toString(), open));

            Answer widget = override(chosen.get("widget"), given.get(p + ".widget"));
            Answer measure = override(chosen.get("measure"), given.get(p + ".measure"));
            Answer agg = override(chosen.get("aggregation"), given.get(p + ".aggregation"));
            Answer dim = override(chosen.get("dimension"), given.get(p + ".dimension"));
            Answer grain = override(chosen.get("grain"), given.get(p + ".grain"));
            // Counting a category is counting rows
            String measureName = measure.choice();
            Column measured = cols.stream().filter(c -> c.name().equals(measureName)).findFirst().orElse(null);
            if ("count".equals(agg.choice()) && measured != null && !"number".equals(measured.type())) {
                measure = new Answer("*", measure.confidence(), measure.probabilities());
            }
            String why = "From your wording";

            record(
                    decisions,
                    questions,
                    p + ".widget",
                    "Display for \u201c" + part + "\u201d",
                    widget,
                    WIDGETS,
                    fixed.containsKey("widget") ? why : reasonFor(widget.choice()));
            record(
                    decisions,
                    questions,
                    p + ".measure",
                    "Value for \u201c" + part + "\u201d",
                    measure,
                    measures,
                    fixed.containsKey("measure") ? why : null);
            if (!"*".equals(measure.choice()))
                record(
                        decisions,
                        questions,
                        p + ".aggregation",
                        "Aggregation for \u201c" + part + "\u201d",
                        agg,
                        AGGS,
                        fixed.containsKey("aggregation") ? why : null);
            boolean needsDim = Set.of("line", "bar", "pie", "heatmap").contains(widget.choice());
            if (needsDim)
                record(
                        decisions,
                        questions,
                        p + ".dimension",
                        "Breakdown for \u201c" + part + "\u201d",
                        dim,
                        dims,
                        fixed.containsKey("dimension") ? why : null);
            if ("line".equals(widget.choice()))
                record(
                        decisions,
                        questions,
                        p + ".grain",
                        "Time grain for \u201c" + part + "\u201d",
                        grain,
                        GRAINS,
                        fixed.containsKey("grain") ? why : null);

            Map<String, Object> tile = GenerateSql.tile(p, part, ds, cols, widget.choice(), measure.choice(), agg.choice(),
                dim.choice(), grain.choice(), topN(part), secondDimension(ds, cols, dim.choice(), part));
            if (tile != null) tiles.add(tile);
        }
        Map<String, Object> plan = new LinkedHashMap<>();
        plan.put("arrangement", "kpi-strip+grid");
        plan.put("tiles", tiles);
        String status =
                tiles.isEmpty() ? "unsupported" : questions.isEmpty() ? "ready" : "needsAnswers";
        return new Result(
                status, title(text), decisions, questions, plan, Map.of("decideMs", ms(start)));
    }

    /** Heatmap needs a second category: the first other category column (v1, no extra model call). */
    private static String secondDimension(Dataset ds, List<Column> cols, String dim, String part) {
        String lower = part.toLowerCase(Locale.ROOT);
        String fallback = null;
        for (Column c : cols) {
            if (!"category".equals(c.type()) || c.name().equals(dim)) continue;
            if (lower.contains(c.name().toLowerCase(Locale.ROOT).replace('_', ' '))) return c.name();
            if (fallback == null) fallback = c.name();
        }
        return fallback;
    }

    static Integer topN(String part) {
        Matcher m = TOP_N.matcher(part);
        return m.find() ? Math.min(100, Integer.parseInt(m.group(1))) : null;
    }

    private static Answer override(Answer answer, String given) {
        if (given == null || given.isBlank()) return answer;
        return new Answer(given, 1.0, Map.of(given, 1.0));
    }

    private static void record(List<Decision> decisions, List<Question> questions, String id, String label,
                               Answer answer, Map<String, ?> options, String reason) {
        List<Map<String, Object>> alternatives = new ArrayList<>();
        answer.probabilities().entrySet().stream()
                .filter(e -> !e.getKey().equals(answer.choice()))
                .sorted((x, y) -> Double.compare(y.getValue(), x.getValue()))
                .limit(2)
                .forEach(
                        e ->
                                alternatives.add(
                                        Map.of(
                                                "choice",
                                                e.getKey(),
                                                "confidence",
                                                round(e.getValue()))));
        decisions.add(new Decision(id, label, answer.choice(), choiceLabel(id, options, answer.choice()), round(answer.confidence()), alternatives, reason));
        if (answer.confidence() < CONFIDENT) {
            List<Map<String, String>> opts = new ArrayList<>();
            opts.add(
                    Map.of(
                            "value",
                            answer.choice(),
                            "label",
                            optionLabel(options, answer.choice())));
            for (Map<String, Object> alt : alternatives) {
                String v = String.valueOf(alt.get("choice"));
                opts.add(Map.of("value", v, "label", optionLabel(options, v)));
            }
            questions.add(new Question(id, label + "?", opts));
        }
    }

    /** Short display name of a choice: the dataset's name instead of its id, words for "*" and "-", else the key. */
    private static String choiceLabel(String id, Map<String, ?> options, String key) {
        if ("*".equals(key)) return "Number of rows";
        if ("-".equals(key)) return "No breakdown";
        if (id.endsWith(".dataset") && options.get(key) != null)
            return String.valueOf(options.get(key));
        return key;
    }

    private static String optionLabel(Map<String, ?> options, String key) {
        Object d = options.get(key);
        if ("*".equals(key)) return "Number of rows";
        if ("-".equals(key)) return "No breakdown";
        return d == null ? key : key + " – " + d;
    }

    private static Map<String, String> labels(List<Dataset> datasets) {
        Map<String, String> out = new LinkedHashMap<>();
        for (Dataset d : datasets) out.put(d.id(), d.name());
        return out;
    }

    private static String reasonFor(String widget) {
        return switch (widget) {
            case "kpi" -> "One value without breakdown";
            case "line" -> "A measure over time";
            case "bar" -> "A measure compared across categories";
            case "pie" -> "Shares of a whole";
            case "table" -> "Individual rows";
            case "heatmap" -> "A measure across two categories";
            case "histogram" -> "Distribution of one value";
            default -> null;
        };
    }

    private static String title(String prompt) {
        String t = split(prompt).get(0);
        t = t.length() > 60 ? t.substring(0, 60).trim() + "…" : t;
        return t.isEmpty() ? "Dashboard" : Character.toUpperCase(t.charAt(0)) + t.substring(1);
    }

    private static double round(double v) { return Math.round(v * 1000) / 1000.0; }

    private static long ms(long start) { return (System.nanoTime() - start) / 1_000_000; }

    private static Map<String, String> linked(String... kv) {
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
        return m;
    }
}
