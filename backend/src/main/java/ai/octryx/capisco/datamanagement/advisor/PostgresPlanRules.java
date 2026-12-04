package ai.octryx.capisco.datamanagement.advisor;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Named Postgres slow-query patterns, checked node by node against a JSON plan. */
final class PostgresPlanRules {

    private PostgresPlanRules() {
    }

    static void walk(JsonNode node, List<Advice> advice, boolean analysed, String origin) {
        if (node == null || node.isMissingNode()) {
            return;
        }
        sequentialScan(node, advice, analysed);
        repeatedInnerScan(node, advice, analysed);
        sortOnDisk(node, advice, analysed, origin);
        nonSargablePredicate(node, advice, origin);
        misEstimate(node, advice, analysed);
        lossyBitmap(node, advice, analysed);

        for (JsonNode child : node.path("Plans")) {
            walk(child, advice, analysed, origin);
        }
    }

    /**
     * A sequential scan that throws most of what it read away. The commonest reason a query is
     * slow, and the one an index actually fixes.
     */
    private static void sequentialScan(JsonNode node, List<Advice> advice, boolean analysed) {
        if (!"Seq Scan".equals(node.path("Node Type").asText())) {
            return;
        }
        String filter = node.path("Filter").asText("");
        if (filter.isBlank()) {
            return;
        }
        String table = node.path("Relation Name").asText("");
        long kept = analysed ? total(node, "Actual Rows") : node.path("Plan Rows").asLong(0);
        long removed = analysed ? total(node, "Rows Removed by Filter")
                : node.path("Rows Removed by Filter").asLong(0);

        if (analysed) {
            // Fewer than one row in ten survives, and there were enough rows for
            // it to matter. Below that an index is not obviously better than the
            // scan the planner chose.
            if (removed < 1000 || kept * 10 > (kept + removed)) {
                return;
            }
        } else if (node.path("Plan Width").asLong(0) == 0) {
            return;
        }

        List<String> columns = columnsIn(filter);
        if (columns.isEmpty()) {
            return;
        }
        String index = "ix_" + table + "_" + String.join("_", columns);
        Map<String, Object> evidence = new LinkedHashMap<>();
        evidence.put("table", table);
        evidence.put("filter", filter);
        if (analysed) {
            evidence.put("rowsKept", kept);
            evidence.put("rowsRemovedByFilter", removed);
        }

        advice.add(new Advice(Advice.INDEX, analysed ? Advice.CERTAIN : Advice.LIKELY,
                "Index " + table + " on " + String.join(", ", columns),
                "Seq Scan on " + table,
                analysed
                        ? "The whole table is read and " + String.format(Locale.ROOT, "%,d", removed)
                                + " rows are thrown away to keep "
                                + String.format(Locale.ROOT, "%,d", kept) + "."
                        : "The whole table is read and filtered afterwards.",
                "Postgres has no index that matches this condition, so its only option is to look"
                        + " at every row and test each one. With an index it goes to the matching"
                        + " rows directly.",
                "Add this index to the schema model for this data source, then plan it. The plan"
                        + " will say what building it costs on the real table - it is built"
                        + " concurrently, so writes are not blocked.",
                "CREATE INDEX " + index + " ON " + table + " (" + String.join(", ", columns) + ")",
                "schema model", evidence));
    }

    /**
     * A node's real row count, not its per-process average. Under a Gather, a parallel-aware node
     * reports what ONE worker saw, and {@code Actual Loops} is how many workers ran it.
     */
    private static long total(JsonNode node, String field) {
        return node.path(field).asLong(0) * Math.max(1, node.path("Actual Loops").asLong(1));
    }

    /**
     * An inner scan run once per outer row. The plan that looks fine on test data and falls over on
     * real data: cost multiplies by the number of loops, so a scan costing two milliseconds costs
     * twenty seconds at ten thousand loops.
     */
    private static void repeatedInnerScan(JsonNode node, List<Advice> advice, boolean analysed) {
        if (!analysed) {
            return;
        }
        String type = node.path("Node Type").asText("");
        if (!type.equals("Seq Scan") && !type.equals("Materialize")) {
            return;
        }
        long loops = node.path("Actual Loops").asLong(1);
        if (loops < 50) {
            return;
        }
        String table = node.path("Relation Name").asText("");
        String condition = node.path("Filter").asText("");
        if (table.isBlank()) {
            return;
        }
        List<String> columns = columnsIn(condition);
        Map<String, Object> evidence = new LinkedHashMap<>();
        evidence.put("table", table);
        evidence.put("loops", loops);
        evidence.put("filter", condition);

        advice.add(new Advice(Advice.INDEX, Advice.CERTAIN,
                "Index the join key on " + table,
                type + " on " + table + ", " + loops + " loops",
                "This scan runs " + String.format(Locale.ROOT, "%,d", loops) + " times - once for"
                        + " every row on the other side of the join.",
                "Without an index on the joined column Postgres re-reads the inner table for each"
                        + " outer row. The cost of one scan is small; multiplied by "
                        + String.format(Locale.ROOT, "%,d", loops) + " it is the query.",
                columns.isEmpty()
                        ? "Index the column this table is joined on. The plan node above this one"
                                + " names it."
                        : "Add this index to the schema model, then plan it.",
                columns.isEmpty() ? null
                        : "CREATE INDEX ix_" + table + "_" + String.join("_", columns)
                                + " ON " + table + " (" + String.join(", ", columns) + ")",
                "schema model", evidence));
    }

    /** A sort that ran out of memory and used the disk. Stated by the plan outright, so it is certain. */
    private static void sortOnDisk(JsonNode node, List<Advice> advice, boolean analysed, String origin) {
        String method = node.path("Sort Method").asText("");
        if (!method.toLowerCase(Locale.ROOT).contains("disk")) {
            return;
        }
        long kb = node.path("Sort Space Used").asLong(0);
        List<String> keys = new ArrayList<>();
        node.path("Sort Key").forEach(k -> keys.add(k.asText()));

        Map<String, Object> evidence = new LinkedHashMap<>();
        evidence.put("sortMethod", method);
        evidence.put("diskKb", kb);
        evidence.put("sortKey", keys);

        advice.add(new Advice(Advice.QUERY, Advice.CERTAIN,
                "This sort did not fit in memory",
                "Sort (" + method + ")",
                "The sort spilled " + kb + " kB to disk.",
                "Postgres sorts in memory up to work_mem and writes to disk beyond it. Disk is"
                        + " where the time went, not the comparison.",
                "Three ways out, in the order they are usually right: return fewer rows (a LIMIT,"
                        + " or a narrower condition) so there is less to sort; add an index that"
                        + " already returns the rows in this order, which removes the sort"
                        + " altogether; or raise work_mem, which is a server setting and affects"
                        + " every query.",
                keys.isEmpty() ? null
                        : "-- an index in this order would remove the sort:\n-- ("
                                + String.join(", ", keys) + ")",
                origin == null ? "the statement" : origin, evidence));
    }

    /**
     * A condition an index cannot be used for. The case that spans both halves, and the reason the
     * split between them is worth drawing carefully: {@code lower(email) = '…'} cannot use an index
     * on {@code email}, and the fix is either to change the statement or to build an index on the
     * expression.
     */
    private static void nonSargablePredicate(JsonNode node, List<Advice> advice, String origin) {
        String filter = node.path("Filter").asText("");
        if (filter.isBlank()) {
            return;
        }
        Matcher wrapped = WRAPPED_COLUMN.matcher(filter);
        Set<String> found = new LinkedHashSet<>();
        while (wrapped.find()) {
            found.add(wrapped.group(0));
        }
        if (found.isEmpty()) {
            return;
        }
        String table = node.path("Relation Name").asText("the table");
        Map<String, Object> evidence = new LinkedHashMap<>();
        evidence.put("filter", filter);
        evidence.put("wrapped", found);

        advice.add(new Advice(Advice.QUERY, Advice.LIKELY,
                "A condition here cannot use an index",
                node.path("Node Type").asText() + " on " + table,
                "The condition applies a function to the column: " + String.join(", ", found)
                        + ".",
                "An index stores the column's values, not the result of calling something on"
                        + " them. Once the column is wrapped, the index no longer matches the"
                        + " condition and Postgres falls back to reading everything.",
                "Either change the condition so the column stands bare on one side - compare"
                        + " against a converted value instead of converting the column - or build"
                        + " an index on the expression itself, which is worth it when many"
                        + " queries are written the same way.",
                "-- an index on the expression, if the statement cannot change:\n-- CREATE INDEX "
                        + "… ON " + table + " ((" + found.iterator().next() + "))",
                origin == null ? "the statement" : origin, evidence));
    }

    /**
     * The planner expected one number of rows and got a very different one. Reported as STATISTICS
     * rather than as an index or a rewrite, because the fix is usually neither: the planner chose a
     * reasonable plan for the numbers it had, and the numbers were wrong.
     */
    private static void misEstimate(JsonNode node, List<Advice> advice, boolean analysed) {
        if (!analysed) {
            return;
        }
        long estimated = node.path("Plan Rows").asLong(0);
        long actual = node.path("Actual Rows").asLong(0);
        long loops = node.path("Actual Loops").asLong(1);
        // Estimate and actual are both per-loop, so they are compared as they
        // stand - and a node that ran many times is left to the nested-loop
        // check above, which is about the loops rather than about the estimate.
        if (loops > 1 || estimated <= 0 || actual < 1000) {
            return;
        }
        long factor = actual / Math.max(1, estimated);
        if (factor < 100) {
            return;
        }
        String table = node.path("Relation Name").asText(node.path("Node Type").asText());
        Map<String, Object> evidence = new LinkedHashMap<>();
        evidence.put("estimatedRows", estimated);
        evidence.put("actualRows", actual);
        evidence.put("factor", factor);

        advice.add(new Advice(Advice.STATISTICS, Advice.CERTAIN,
                "The planner's numbers are badly out on " + table,
                node.path("Node Type").asText() + " on " + table,
                "It expected " + String.format(Locale.ROOT, "%,d", estimated) + " rows and got "
                        + String.format(Locale.ROOT, "%,d", actual) + " - " + factor
                        + " times more.",
                "Every choice above this node - which join, which order, whether to sort - was"
                        + " made from that estimate. A plan built on a number this wrong is"
                        + " usually the wrong plan, and adding an index to make the wrong plan"
                        + " faster is optimising for a mistake.",
                "Run ANALYZE on " + table + " first and look at the plan again. If the estimate"
                        + " is still out afterwards, the condition is one Postgres cannot"
                        + " estimate from single-column statistics - correlated columns need"
                        + " CREATE STATISTICS.",
                "ANALYZE " + table, "the database", evidence));
    }

    /** A bitmap scan that had to re-check most of what it fetched. */
    private static void lossyBitmap(JsonNode node, List<Advice> advice, boolean analysed) {
        if (!analysed || !"Bitmap Heap Scan".equals(node.path("Node Type").asText())) {
            return;
        }
        long rechecked = node.path("Rows Removed by Index Recheck").asLong(0);
        long actual = node.path("Actual Rows").asLong(0);
        if (rechecked < 10_000 || rechecked < actual) {
            return;
        }
        String table = node.path("Relation Name").asText("");
        Map<String, Object> evidence = new LinkedHashMap<>();
        evidence.put("table", table);
        evidence.put("rowsRemovedByRecheck", rechecked);
        evidence.put("rowsKept", actual);

        advice.add(new Advice(Advice.INDEX, Advice.LIKELY,
                "The index on " + table + " is not selective enough",
                "Bitmap Heap Scan on " + table,
                String.format(Locale.ROOT, "%,d", rechecked) + " rows were fetched and thrown"
                        + " away again, to keep " + String.format(Locale.ROOT, "%,d", actual)
                        + ".",
                "The bitmap ran out of memory and fell back to marking whole pages rather than"
                        + " rows, so every row on those pages had to be fetched and re-tested.",
                "An index that matches more of the condition - the columns in the WHERE together"
                        + " rather than one of them - would return fewer pages to begin with.",
                null, "schema model", evidence));
    }

    // ------------------------------------------------------------ the parts

    /** Columns named in a filter expression, read from the text Postgres printed (not a parse tree). */
    static List<String> columnsIn(String filter) {
        Set<String> columns = new LinkedHashSet<>();
        Matcher matcher = COLUMN_COMPARISON.matcher(filter);
        while (matcher.find()) {
            String name = matcher.group(1);
            if (!RESERVED.contains(name.toLowerCase(Locale.ROOT))) {
                columns.add(name);
            }
        }
        return new ArrayList<>(columns);
    }

    /** A bare column on one side of a comparison ({@code country = 'DE'}); a qualified name keeps its last part. */
    private static final Pattern COLUMN_COMPARISON = Pattern.compile(
            "\\(?\\b(?:[a-z_][a-z0-9_]*\\.)?([a-z_][a-z0-9_]*)\\s*(?:=|<|>|<=|>=|<>|~~|IS\\s)",
            Pattern.CASE_INSENSITIVE);

    /** A column with something called on it - the shape an index cannot serve. */
    private static final Pattern WRAPPED_COLUMN = Pattern.compile(
            "\\b(?:lower|upper|trim|btrim|date_trunc|to_char|coalesce|substr|substring|cast)"
                    + "\\s*\\([^()]*\\)|\\b[a-z_][a-z0-9_]*::[a-z ]+",
            Pattern.CASE_INSENSITIVE);

    /** Words that appear in filter text and are not columns. */
    private static final Set<String> RESERVED = Set.of("and", "or", "not", "null", "true",
            "false", "any", "all", "case", "when", "then", "else", "end", "text", "numeric",
            "bpchar", "varchar", "timestamp", "date", "interval");
}
