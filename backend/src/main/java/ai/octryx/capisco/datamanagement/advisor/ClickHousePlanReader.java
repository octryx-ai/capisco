package ai.octryx.capisco.datamanagement.advisor;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads the text of {@code EXPLAIN PLAN indexes = 1} from ClickHouse and says what would make the
 * query read less. ClickHouse has no row-by-row index lookups to recommend; what decides the cost
 * is how many granules (blocks of ~8192 rows) of a MergeTree table are read.
 */
final class ClickHousePlanReader {

    /** Below this the table is small enough that reading it whole is fine. */
    static final long MIN_GRANULES = 64;

    private static final Pattern READ = Pattern.compile("ReadFromMergeTree\\s*\\(([^)]*)\\)");
    private static final Pattern FRACTION = Pattern.compile("(\\d+)\\s*/\\s*(\\d+)");

    private ClickHousePlanReader() {
    }

    /** One table read and what its indexes did for it. */
    record TableRead(String table, List<String> keys, String condition, long selected, long total,
                     boolean hasPrimaryKey) {
    }

    /** Collects one ReadFromMergeTree block while the lines go by. */
    private static final class Block {
        final String table;
        final List<String> keys = new ArrayList<>();
        String condition;
        long selected = -1;
        long total = -1;
        boolean hasPrimaryKey;

        Block(String table) {
            this.table = table;
        }

        TableRead done() {
            return new TableRead(table, List.copyOf(keys), condition, selected, total, hasPrimaryKey);
        }
    }

    static List<TableRead> reads(List<String> lines) {
        List<TableRead> out = new ArrayList<>();
        Block block = null;
        // Which index section the current line belongs to: PrimaryKey, MinMax, Partition, Skip.
        String section = null;
        boolean inKeys = false;
        for (String raw : lines) {
            String line = raw == null ? "" : raw.trim();
            Matcher read = READ.matcher(line);
            if (read.find()) {
                if (block != null) {
                    out.add(block.done());
                }
                block = new Block(read.group(1).trim());
                section = null;
                inKeys = false;
                continue;
            }
            if (block == null || line.isEmpty()) {
                continue;
            }
            if (line.equals("PrimaryKey")) {
                section = "PrimaryKey";
                block.hasPrimaryKey = true;
                inKeys = false;
                continue;
            }
            if (line.equals("MinMax") || line.equals("Partition") || line.startsWith("Skip")) {
                section = line;
                inKeys = false;
                continue;
            }
            if (section == null) {
                continue;
            }
            if (line.startsWith("Granules:")) {
                // Every index section reports the granules left after it; the first one's
                // total is the table, the last one's selection is what is really read.
                Matcher f = FRACTION.matcher(line);
                if (f.find()) {
                    block.selected = Long.parseLong(f.group(1));
                    block.total = Math.max(block.total, Long.parseLong(f.group(2)));
                }
                inKeys = false;
                continue;
            }
            if (!"PrimaryKey".equals(section)) {
                continue;
            }
            if (line.startsWith("Keys:")) {
                String rest = line.substring("Keys:".length()).trim();
                if (!rest.isEmpty()) {
                    block.keys.add(rest);
                }
                inKeys = true;
            } else if (line.startsWith("Condition:")) {
                block.condition = line.substring("Condition:".length()).trim();
                inKeys = false;
            } else if (line.contains(":")) {
                // Parts:, Search Algorithm:, Ranges: - the key list is over. A key itself
                // may well carry parentheses (toDate(created_at)), so those do not end it.
                inKeys = false;
            } else if (inKeys) {
                block.keys.add(line);
            }
        }
        if (block != null) {
            out.add(block.done());
        }
        return out;
    }

    /** The headline for the advice panel. */
    static String message(List<String> lines, List<Advice> advice) {
        if (!advice.isEmpty()) {
            return Advice.reading(advice, 0);
        }
        if (reads(lines).isEmpty()) {
            return "This plan reads no MergeTree table, so there is no sorting key to judge."
                    + " The plan is below.";
        }
        return "The sorting key narrows this read, or the table is small enough that it does"
                + " not matter; nothing stands out in the plan.";
    }

    static List<Advice> advise(List<String> lines, String origin) {
        List<Advice> advice = new ArrayList<>();
        for (TableRead read : reads(lines)) {
            Map<String, Object> evidence = new LinkedHashMap<>();
            evidence.put("table", read.table());
            evidence.put("sortingKey", read.keys());
            evidence.put("condition", read.condition());
            if (read.total() >= 0) {
                evidence.put("granulesRead", read.selected());
                evidence.put("granulesTotal", read.total());
            }
            String where = origin != null ? origin : "the statement";
            if (!read.hasPrimaryKey()) {
                if (read.total() >= 0 && read.total() < MIN_GRANULES) {
                    continue;
                }
                advice.add(new Advice(Advice.QUERY, Advice.WORTH_A_LOOK,
                        "No sorting key narrows this read",
                        "ReadFromMergeTree (" + read.table() + ")",
                        read.table() + " is read without a primary-key step - either the table"
                                + " has no sorting key, or the query gives it nothing to use.",
                        "In ClickHouse the sorting key is the index: without it every query reads"
                                + " the table whole.",
                        "Filter on the table's sorting-key columns; if the table really has none,"
                                + " that is a table design question (ORDER BY of the table).",
                        null, where, evidence));
                continue;
            }
            if (read.total() < MIN_GRANULES || read.selected() < 0) {
                continue;
            }
            String keyList = read.keys().isEmpty() ? "its sorting key" : String.join(", ", read.keys());
            boolean whole = read.selected() >= read.total();
            if (whole) {
                advice.add(new Advice(Advice.QUERY, Advice.CERTAIN,
                        "Reads the whole table",
                        "ReadFromMergeTree (" + read.table() + ")",
                        "All " + read.total() + " granules of " + read.table() + " are read: the"
                                + " filter does not narrow by the sorting key (" + keyList + ").",
                        "ClickHouse skips data only by the sorting key. A condition on other"
                                + " columns is checked after reading, so it saves nothing on I/O.",
                        "Add a condition on the leading sorting-key column(s) (" + keyList + "),"
                                + " for example the tenant or a time range. If this filter is the"
                                + " common one, a projection or data-skipping index on it is the"
                                + " schema-side fix.",
                        null, where, evidence));
            } else if (read.selected() * 2 > read.total()) {
                advice.add(new Advice(Advice.QUERY, Advice.WORTH_A_LOOK,
                        "Reads most of the table",
                        "ReadFromMergeTree (" + read.table() + ")",
                        read.selected() + " of " + read.total() + " granules of " + read.table()
                                + " are read.",
                        "The sorting key (" + keyList + ") narrows the read only a little for"
                                + " this condition.",
                        "A tighter condition on " + keyList + " reads less.",
                        null, where, evidence));
            }
        }
        return advice;
    }
}
