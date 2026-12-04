package ai.octryx.capisco.datamanagement.modelling;

import java.util.Locale;

/** What a step costs, in words somebody can act on: lock, rewrite, scan or irreversible. */
public final class StepClassifier {

    private StepClassifier() {
    }

    /** Metadata only. The table is not read. */
    public static final String INSTANT = "INSTANT";
    /** Free on Postgres 11 and later, a full rewrite before it. */
    public static final String INSTANT_SINCE_PG11 = "INSTANT_SINCE_PG11";
    /** The whole table is rewritten. Minutes on a million rows, hours on a billion. */
    public static final String REWRITE = "REWRITE";
    /** Writes block for the duration. */
    public static final String LOCKING = "LOCKING";
    /** Reads the whole table, and lets reads and writes through while it does. */
    public static final String SCAN = "SCAN";
    /** The data is gone afterwards. No plan can undo it. */
    public static final String IRREVERSIBLE = "IRREVERSIBLE";
    /** Not an ALTER at all - a migration project. See {@link SchemaDiff}. */
    public static final String NOT_IN_PLACE = "NOT_IN_PLACE";

    /** Severity order of the classes, worst first, used for a plan's headline only. */
    public static int severity(String classification) {
        return switch (classification == null ? "" : classification) {
            case NOT_IN_PLACE -> 0;
            case IRREVERSIBLE -> 1;
            case REWRITE -> 2;
            case LOCKING -> 3;
            case SCAN -> 4;
            case INSTANT_SINCE_PG11 -> 5;
            default -> 6;
        };
    }

    /** A sentence about this step's cost. Deliberately concrete. */
    public static String reading(String classification, long approxRows, long bytes) {
        String size = approxRows < 0 ? "an unknown number of rows"
                : rows(approxRows) + " (" + bytes(bytes) + ")";
        String duration = howLong(bytes);
        return switch (classification == null ? "" : classification) {
            case INSTANT -> "Metadata only - the table is not read.";
            case INSTANT_SINCE_PG11 ->
                    "Metadata only on Postgres 11 and later. On an older server this rewrites "
                            + size + ".";
            case REWRITE -> "Rewrites the whole table: " + size + "." + duration
                    + " An exclusive lock is held throughout, so reads and writes wait for all"
                    + " of it.";
            case LOCKING -> "Blocks writes on the table while it runs (" + size + ")." + duration;
            case SCAN -> "Reads " + size + " while reads and writes carry on." + duration
                    + " Nothing waits for it.";
            case IRREVERSIBLE -> "Destroys data - " + size
                    + " - and nothing in this plan can put it back.";
            case NOT_IN_PLACE -> "Cannot be done as an ALTER. This is a migration in its own"
                    + " right, not a step.";
            default -> "Cost unknown.";
        };
    }

    /** Roughly how long moving that many bytes takes. */
    static String howLong(long bytes) {
        if (bytes <= 0) {
            return "";
        }
        long seconds = bytes / (100L * 1024 * 1024);
        if (seconds < 60) {
            return "";
        }
        if (seconds < 3600) {
            return " Reckon on roughly " + Math.max(1, seconds / 60) + " minute"
                    + (seconds / 60 == 1 ? "" : "s") + " at 100 MB/s.";
        }
        double hours = seconds / 3600.0;
        return String.format(Locale.ROOT,
                " Reckon on roughly %.1f hours at 100 MB/s - that is a maintenance window,"
                + " not a deployment step.", hours);
    }

    /**
     * The size past which a single statement stops being a sensible plan; warned about, not
     * refused.
     */
    public static final long HOURS_LONG_BYTES = 200L * 1024 * 1024 * 1024;

    private static String rows(long count) {
        return String.format(Locale.ROOT, "%,d row%s", count, count == 1 ? "" : "s");
    }

    /** Bytes as somebody would say them, because 4514414592 is not a number anybody reads. */
    static String bytes(long size) {
        if (size < 0) {
            return "size unknown";
        }
        String[] units = {"B", "kB", "MB", "GB", "TB", "PB"};
        double value = size;
        int unit = 0;
        while (value >= 1024 && unit < units.length - 1) {
            value /= 1024;
            unit++;
        }
        return unit == 0 ? size + " B"
                : String.format(Locale.ROOT, "%.1f %s", value, units[unit]);
    }

    /**
     * Whether changing a column from one type to another rewrites the table; a few widenings do
     * not.
     */
    public static boolean rewritesOnTypeChange(String fromType, String toType) {
        String from = normalise(fromType);
        String to = normalise(toType);
        if (from.equals(to)) {
            return false;
        }
        if (isVarchar(from) && (isVarchar(to) || to.equals("text"))) {
            // Widening or unbounding is free; narrowing has to verify every row.
            int fromLength = length(from);
            int toLength = length(to);
            return toLength >= 0 && (fromLength < 0 || toLength < fromLength);
        }
        if (from.startsWith("numeric") && to.equals("numeric")) {
            // Dropping precision and scale is free; imposing them is not.
            return false;
        }
        return true;
    }

    private static boolean isVarchar(String type) {
        return type.startsWith("character varying") || type.startsWith("varchar");
    }

    /** The declared length, or -1 for unbounded. */
    private static int length(String type) {
        int open = type.indexOf('(');
        int close = type.indexOf(')');
        if (open < 0 || close < open) {
            return -1;
        }
        try {
            return Integer.parseInt(type.substring(open + 1, close).trim());
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    private static String normalise(String type) {
        return type == null ? "" : type.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }
}
