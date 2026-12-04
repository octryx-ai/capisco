package ai.octryx.capisco.datamanagement.modelling;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * How a partitioned table gets its next partitions, as a rule rather than a list of modelled
 * partitions.
 */
public record PartitionPolicy(String every, int ahead, Integer retain, String action) {

    public static final String DAY = "DAY";
    public static final String WEEK = "WEEK";
    public static final String MONTH = "MONTH";
    public static final String YEAR = "YEAR";

    /** What happens to a partition past its retention. */
    public static final String DETACH = "DETACH";
    public static final String DROP = "DROP";

    /** The fact a table object carries when it has a policy. */
    public static final String FACT = "partitionPolicy";

    /**
     * Reads a policy off a table object, or null when it has none. A malformed policy is refused
     * rather than defaulted.
     */
    @SuppressWarnings("unchecked")
    public static PartitionPolicy of(SchemaObject table) {
        Object raw = table == null ? null : table.facts().get(FACT);
        if (!(raw instanceof Map<?, ?> map)) {
            return null;
        }
        Map<String, Object> values = (Map<String, Object>) map;
        String every = String.valueOf(values.getOrDefault("every", "")).toUpperCase(Locale.ROOT);
        if (!List.of(DAY, WEEK, MONTH, YEAR).contains(every)) {
            throw new IllegalArgumentException("The partition policy on " + table.name()
                    + " says every '" + values.get("every") + "'. It has to be one of DAY, WEEK,"
                    + " MONTH or YEAR - a policy that cannot be read is not applied, because a"
                    + " scheduled job acting on a guess is worse than one that does nothing.");
        }
        int ahead = number(values.get("ahead"), 3);
        if (ahead < 1) {
            throw new IllegalArgumentException("The partition policy on " + table.name()
                    + " keeps " + ahead + " partitions ahead. With none ahead, the first insert"
                    + " past the last boundary is rejected - which is the outage this policy"
                    + " exists to prevent.");
        }
        Integer retain = values.get("retain") == null ? null : number(values.get("retain"), 0);
        String action = String.valueOf(values.getOrDefault("action", DETACH))
                .toUpperCase(Locale.ROOT);
        if (!List.of(DETACH, DROP).contains(action)) {
            throw new IllegalArgumentException("The partition policy on " + table.name()
                    + " says '" + values.get("action") + "' past retention. It has to be DETACH"
                    + " or DROP.");
        }
        return new PartitionPolicy(every, ahead, retain, action);
    }

    /** A policy as it is stored on a table object. */
    public Map<String, Object> asFact() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("every", every);
        out.put("ahead", ahead);
        out.put("retain", retain);
        out.put("action", action);
        return out;
    }

    /** One partition the policy says should exist. */
    public record Slot(String name, LocalDateTime from, LocalDateTime to) {

        public String bound() {
            return "FOR VALUES FROM ('" + BOUND.format(from) + "') TO ('" + BOUND.format(to) + "')";
        }
    }

    private static final DateTimeFormatter BOUND =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    /** The partitions that should exist, from the one covering today to the last one kept ahead. */
    public List<Slot> expected(String table, LocalDate today) {
        List<Slot> slots = new ArrayList<>();
        LocalDate start = floor(today);
        for (int i = 0; i <= ahead; i++) {
            LocalDate from = advance(start, i);
            LocalDate to = advance(start, i + 1);
            slots.add(new Slot(table + "_" + suffix(from), from.atStartOfDay(),
                    to.atStartOfDay()));
        }
        return slots;
    }

    /**
     * Partitions whose period ended longer ago than the retention allows.
     *
     * @param existing the leaf names that are actually there
     */
    public List<String> pastRetention(String table, List<String> existing, LocalDate today) {
        List<String> out = new ArrayList<>();
        if (retain == null || retain <= 0) {
            return out;
        }
        LocalDate cutoff = advance(floor(today), -retain);
        for (String leaf : existing) {
            LocalDate from = dateOf(table, leaf);
            if (from != null && from.isBefore(cutoff)) {
                out.add(leaf);
            }
        }
        return out;
    }

    /** The start of the period a date falls in. */
    private LocalDate floor(LocalDate date) {
        return switch (every) {
            case DAY -> date;
            case WEEK -> date.with(java.time.DayOfWeek.MONDAY);
            case MONTH -> date.withDayOfMonth(1);
            default -> date.withDayOfYear(1);
        };
    }

    private LocalDate advance(LocalDate from, int periods) {
        return switch (every) {
            case DAY -> from.plusDays(periods);
            case WEEK -> from.plusWeeks(periods);
            case MONTH -> from.plusMonths(periods);
            default -> from.plusYears(periods);
        };
    }

    /** The sortable suffix a partition of this period carries. */
    private String suffix(LocalDate from) {
        return switch (every) {
            case DAY -> from.format(DateTimeFormatter.ofPattern("yyyy_MM_dd"));
            case WEEK -> from.format(DateTimeFormatter.ofPattern("yyyy'w'ww"));
            case MONTH -> from.format(DateTimeFormatter.ofPattern("yyyy_MM"));
            default -> from.format(DateTimeFormatter.ofPattern("yyyy"));
        };
    }

    /** The period a leaf's name says it holds, or null when it is not ours. */
    private LocalDate dateOf(String table, String leaf) {
        String prefix = table + "_";
        if (!leaf.startsWith(prefix)) {
            return null;
        }
        String tail = leaf.substring(prefix.length());
        try {
            return switch (every) {
                case DAY -> LocalDate.parse(tail,
                        DateTimeFormatter.ofPattern("yyyy_MM_dd"));
                case WEEK -> LocalDate.parse(tail + "_1",
                        DateTimeFormatter.ofPattern("yyyy'w'ww_e"));
                case MONTH -> LocalDate.parse(tail + "_01",
                        DateTimeFormatter.ofPattern("yyyy_MM_dd"));
                default -> LocalDate.of(Integer.parseInt(tail), 1, 1);
            };
        } catch (RuntimeException e) {
            /* A partition whose name this policy cannot read is never treated as retired. */
            return null;
        }
    }

    private static int number(Object value, int fallback) {
        if (value instanceof Number n) {
            return n.intValue();
        }
        try {
            return Integer.parseInt(String.valueOf(value));
        } catch (RuntimeException e) {
            return fallback;
        }
    }
}
