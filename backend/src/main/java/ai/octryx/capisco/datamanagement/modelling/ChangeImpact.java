package ai.octryx.capisco.datamanagement.modelling;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** What a schema change would reach: datasets, queries, and the pages built on them. */
@Service
public class ChangeImpact {

    @PersistenceContext
    private EntityManager entityManager;

    public static final String BREAKS = "BREAKS";
    public static final String MENTIONS = "MENTIONS";

    public static final String DATASET = "DATASET";
    public static final String QUERY = "QUERY";
    public static final String PAGE = "PAGE";

    /**
     * @param kind what was found - a dataset, a library query, or a page @param via what it hangs
     * on, so the chain is readable without a diagram
     */
    public record Impact(String kind, String name, String via, String object, String step,
                         String finding, String reading) {

        public Map<String, Object> asMap() {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("kind", kind);
            out.put("name", name);
            out.put("via", via);
            out.put("object", object);
            out.put("step", step);
            out.put("finding", finding);
            out.put("reading", reading);
            return out;
        }
    }

    private record Dataset(long id, String name, String type, String table, String query,
                           List<String> columns) {
    }

    /** What the steps of this plan would reach. Only the steps that take something away. */
    public List<Impact> of(long dataSourceId, List<ChangeStep> steps) {
        List<Dataset> datasets = datasetsOn(dataSourceId);
        if (datasets.isEmpty()) {
            return List.of();
        }
        List<Impact> impacts = new ArrayList<>();
        for (ChangeStep step : steps) {
            String table = tableOf(step);
            String column = columnOf(step);
            if (table == null || !takesSomethingAway(step)) {
                continue;
            }
            for (Dataset dataset : datasets) {
                Impact impact = judge(dataset, step, table, column);
                if (impact == null) {
                    continue;
                }
                impacts.add(impact);
                // Only follow the chain from a dataset that is really touched, or every page would
                // be reported.
                impacts.addAll(queriesOn(dataset, step, table, column));
                impacts.addAll(pagesOn(dataset, step, table, column));
            }
        }
        return dedupe(impacts);
    }

    // ------------------------------------------------------------- datasets

    private Impact judge(Dataset dataset, ChangeStep step, String table, String column) {
        boolean namesTable = table.equalsIgnoreCase(dataset.table());
        if (namesTable && column == null) {
            return new Impact(DATASET, dataset.name(), "data source", table, step.description(),
                    BREAKS, "This dataset reads " + table + " directly. After this step there is "
                            + "no " + table + " for it to read.");
        }
        if (namesTable && dataset.columns().stream().anyMatch(column::equalsIgnoreCase)) {
            return new Impact(DATASET, dataset.name(), "data source", table + "." + column,
                    step.description(), BREAKS, "This dataset exposes " + column + " from "
                            + table + ".");
        }
        String needle = column == null ? table : column;
        if (mentions(dataset.query(), needle)) {
            return new Impact(DATASET, dataset.name(), "data source",
                    column == null ? table : table + "." + column, step.description(), MENTIONS,
                    "This dataset's query mentions " + needle + ". Whether it really depends on "
                            + "it can only be answered by reading the query - it is not parsed "
                            + "here, because a parser that is wrong on the day it matters is "
                            + "worse than a warning that says it is unsure.");
        }
        return null;
    }

    // -------------------------------------------------------------- queries

    @SuppressWarnings("unchecked")
    private List<Impact> queriesOn(Dataset dataset, ChangeStep step, String table, String column) {
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT name, coalesce(sql_text, '') FROM appbuilder_query_definition
             WHERE dataset_id = :id ORDER BY name
            """).setParameter("id", dataset.id()).getResultList();

        List<Impact> out = new ArrayList<>();
        String needle = column == null ? table : column;
        for (Object[] row : rows) {
            String name = String.valueOf(row[0]);
            boolean names = mentions(String.valueOf(row[1]), needle);
            out.add(new Impact(QUERY, name, dataset.name(),
                    column == null ? table : table + "." + column, step.description(),
                    MENTIONS,
                    names
                            ? "This query in the library reads " + dataset.name() + " and its "
                                    + "text mentions " + needle + "."
                            : "This query in the library reads " + dataset.name()
                                    + ". Its own text does not mention " + needle
                                    + ", so it may well survive - but it is downstream."));
        }
        return out;
    }

    // ---------------------------------------------------------------- pages

    /**
     * The pages that are live on this dataset. The newest published version of each page, not every
     * version ever published.
     */
    @SuppressWarnings("unchecked")
    private List<Impact> pagesOn(Dataset dataset, ChangeStep step, String table, String column) {
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT DISTINCT ON (v.page_id) p.name, v.layout_json
              FROM appbuilder_page_version v
              JOIN appbuilder_page p ON p.id = v.page_id
             WHERE v.is_published = true
               AND v.layout_json LIKE :binding
             ORDER BY v.page_id, v.version DESC
            """).setParameter("binding", "%\"datasetId\": \"" + dataset.id() + "\"%")
            .getResultList();

        List<Impact> out = new ArrayList<>();
        String needle = column == null ? table : column;
        for (Object[] row : rows) {
            String name = String.valueOf(row[0]);
            boolean names = mentions(String.valueOf(row[1]), needle);
            out.add(new Impact(PAGE, name, dataset.name(),
                    column == null ? table : table + "." + column, step.description(),
                    MENTIONS,
                    names
                            ? "This page is published on " + dataset.name() + " and its own "
                                    + "query text mentions " + needle + " - open it before "
                                    + "applying."
                            : "This page is published on " + dataset.name() + ". Its layout "
                                    + "does not mention " + needle + " by name, so it may be "
                                    + "unaffected - but it is what somebody opens."));
        }
        return out;
    }

    // ----------------------------------------------------------------- bits

    /**
     * Whether a text names something as a whole word, so {@code country} does not match {@code
     * country_code}.
     */
    private static boolean mentions(String text, String needle) {
        if (text == null || text.isBlank() || needle == null || needle.isBlank()) {
            return false;
        }
        return text.toLowerCase(Locale.ROOT).matches("(?s).*\\b"
                + java.util.regex.Pattern.quote(needle.toLowerCase(Locale.ROOT)) + "\\b.*");
    }

    /** One line per thing, not one per step that reaches it. */
    private static List<Impact> dedupe(List<Impact> impacts) {
        Map<String, Impact> best = new LinkedHashMap<>();
        for (Impact impact : impacts) {
            String key = impact.kind() + "|" + impact.name() + "|" + impact.object();
            Impact kept = best.get(key);
            // BREAKS outranks MENTIONS: the stronger statement is the one
            // somebody has to act on.
            if (kept == null || (BREAKS.equals(impact.finding())
                    && !BREAKS.equals(kept.finding()))) {
                best.put(key, impact);
            }
        }
        return new ArrayList<>(best.values());
    }

    private static boolean takesSomethingAway(ChangeStep step) {
        return switch (step.action()) {
            case ChangeStep.DROP_COLUMN, ChangeStep.ALTER_COLUMN, ChangeStep.DROP_TABLE,
                 ChangeStep.DETACH_PARTITION -> true;
            default -> false;
        };
    }

    private static String tableOf(ChangeStep step) {
        String key = step.objectKey();
        int colon = key.indexOf(':');
        if (colon < 0) {
            return null;
        }
        String name = key.substring(colon + 1);
        if (key.startsWith(SchemaObject.COLUMN + ":")) {
            int dot = name.indexOf('.');
            return dot < 0 ? name : name.substring(0, dot);
        }
        if (key.startsWith(SchemaObject.TABLE + ":")) {
            return name;
        }
        if (key.startsWith(SchemaObject.PARTITION + ":")) {
            int slash = name.indexOf('/');
            return slash < 0 ? name : name.substring(0, slash);
        }
        return null;
    }

    private static String columnOf(ChangeStep step) {
        if (!step.objectKey().startsWith(SchemaObject.COLUMN + ":")) {
            return null;
        }
        String name = step.objectKey().substring(step.objectKey().indexOf(':') + 1);
        int dot = name.indexOf('.');
        return dot < 0 ? null : name.substring(dot + 1);
    }

    @SuppressWarnings("unchecked")
    private List<Dataset> datasetsOn(long dataSourceId) {
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT d.id, d.name, d.type, d.table_name, d.query
              FROM datasets d WHERE d.datasource_id = :ds ORDER BY d.name
            """).setParameter("ds", dataSourceId).getResultList();
        List<Dataset> out = new ArrayList<>();
        for (Object[] row : rows) {
            long id = ((Number) row[0]).longValue();
            List<String> columns = entityManager.createNativeQuery(
                    "SELECT name FROM dataset_columns WHERE dataset_id = :id AND active = true")
                    .setParameter("id", id).getResultList();
            out.add(new Dataset(id, String.valueOf(row[1]), String.valueOf(row[2]),
                    row[3] == null ? null : String.valueOf(row[3]),
                    row[4] == null ? null : String.valueOf(row[4]), columns));
        }
        return out;
    }

    /** The headline a plan carries above its steps. */
    public static String reading(List<Impact> impacts) {
        if (impacts.isEmpty()) {
            return "Nothing built on this data source reads anything this plan takes away.";
        }
        long breaks = impacts.stream().filter(i -> BREAKS.equals(i.finding())).count();
        Set<String> pages = new LinkedHashSet<>();
        Set<String> queries = new LinkedHashSet<>();
        for (Impact impact : impacts) {
            if (PAGE.equals(impact.kind())) {
                pages.add(impact.name());
            }
            if (QUERY.equals(impact.kind())) {
                queries.add(impact.name());
            }
        }
        List<String> parts = new ArrayList<>();
        if (breaks > 0) {
            parts.add(breaks + " dataset reference" + (breaks == 1 ? "" : "s")
                    + " would stop working");
        }
        if (!queries.isEmpty()) {
            parts.add(queries.size() + (queries.size() == 1
                    ? " library query reads them" : " library queries read them"));
        }
        if (!pages.isEmpty()) {
            parts.add(pages.size() + " published page" + (pages.size() == 1 ? "" : "s")
                    + " sit" + (pages.size() == 1 ? "s" : "") + " on top: "
                    + String.join(", ", pages));
        }
        if (parts.isEmpty()) {
            parts.add(impacts.size() + " thing" + (impacts.size() == 1 ? "" : "s")
                    + " mention a name this plan touches");
        }
        return String.join("; ", parts) + ".";
    }
}
