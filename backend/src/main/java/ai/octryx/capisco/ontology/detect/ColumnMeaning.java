package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.model.PropertyKind;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/** Reads meaning into column and table names: property kind, title column, hidden columns and a fitting icon. */
public final class ColumnMeaning {

    private static final Pattern STATUS = Pattern.compile("(status|state|stage|phase|type|category|kind)|.*_(status|state|type|category)");
    private static final Pattern COUNTRY = Pattern.compile("(country|country_code|nation)|.*_country(_code)?");
    private static final Pattern AMOUNT = Pattern.compile(".*(amount|price|total|cost|revenue|balance|fee|value|sum)$");
    private static final Pattern HIDDEN = Pattern.compile(".*(password|passwd|secret|token|hash|salt|api_key).*");
    private static final List<String> TITLES = List.of("name", "title", "label", "display_name", "full_name",
            "company_name", "email", "number", "code");
    private static final List<String> EVENT_TIMES = List.of("occurred_at", "event_time", "happened_at", "timestamp",
            "created_at", "event_date", "date", "time");
    /** Keys of the icon library's line set (see the frontend's lineIcons.ts), matched on the type name. */
    private static final List<String[]> ICONS = List.of(
            new String[]{"customer|client|person|user|employee|contact|member", "person"},
            new String[]{"order|purchase|cart|booking", "cart"},
            new String[]{"categor|class|taxonom|group|segment", "folder"},
            new String[]{"product|item|article|sku|part", "package"},
            new String[]{"invoice|bill|document|contract", "document"},
            new String[]{"supplier|vendor|company|organization|organisation|partner", "building"},
            new String[]{"machine|equipment|device|asset|line|plant", "machine"},
            new String[]{"event|log|history|activity", "activity"},
            new String[]{"location|address|store|site|warehouse|region", "location"},
            new String[]{"tag|label", "tag"},
            new String[]{"project|task|ticket|issue", "task"});

    private ColumnMeaning() {
    }

    public static PropertyKind kind(SchemaSnapshot.Column column, boolean isKey) {
        String name = column.name().toLowerCase(Locale.ROOT);
        if (isKey || name.endsWith("_id") || name.equals("id")) return PropertyKind.KEY;
        if (column.isTime()) return PropertyKind.TIME;
        if (COUNTRY.matcher(name).matches()) return PropertyKind.COUNTRY;
        if (STATUS.matcher(name).matches()) return PropertyKind.STATUS;
        if (column.isNumeric() && (AMOUNT.matcher(name).matches() || column.type().matches(".*(numeric|decimal|money).*"))) {
            return PropertyKind.AMOUNT;
        }
        return PropertyKind.TEXT;
    }

    private static boolean referenceLike(String column) {
        String n = column.toLowerCase(Locale.ROOT);
        return n.equals("id") || n.endsWith("_id") || n.endsWith("_key");
    }

    public static boolean hidden(String column) {
        return HIDDEN.matcher(column.toLowerCase(Locale.ROOT)).matches();
    }

    /** The column that names an object best: a name-like text column, else the key. */
    public static String title(SchemaSnapshot.Table table, String keyColumn) {
        for (String wanted : TITLES) {
            Optional<SchemaSnapshot.Column> exact = table.column(wanted);
            if (exact.isPresent()) return exact.get().name();
        }
        for (SchemaSnapshot.Column c : table.columns()) {
            String n = c.name().toLowerCase(Locale.ROOT);
            if (c.isText() && (n.endsWith("_name") || n.endsWith("_number") || n.endsWith("_title"))) return c.name();
        }
        return table.columns().stream().filter(SchemaSnapshot.Column::isText)
                .filter(c -> !c.name().equalsIgnoreCase(keyColumn) && !hidden(c.name()) && !referenceLike(c.name()))
                .map(SchemaSnapshot.Column::name).findFirst().orElse(keyColumn);
    }

    /** The time column of an event table: a well-known name first, else the first time-typed column. */
    public static Optional<String> eventTime(SchemaSnapshot.Table table) {
        for (String wanted : EVENT_TIMES) {
            Optional<SchemaSnapshot.Column> c = table.column(wanted);
            if (c.isPresent() && c.get().isTime()) return Optional.of(c.get().name());
        }
        return table.columns().stream().filter(SchemaSnapshot.Column::isTime).map(SchemaSnapshot.Column::name).findFirst();
    }

    /** A describing column of an event: its type, status or name. */
    public static String eventTitle(SchemaSnapshot.Table table) {
        for (String wanted : List.of("event_type", "type", "status", "name", "title", "description", "action")) {
            Optional<SchemaSnapshot.Column> c = table.column(wanted);
            if (c.isPresent()) return c.get().name();
        }
        return null;
    }

    public static String icon(String typeName) {
        String n = typeName.toLowerCase(Locale.ROOT);
        for (String[] icon : ICONS) {
            if (Pattern.compile(".*(" + icon[0] + ").*").matcher(n).matches()) return icon[1];
        }
        return "box";
    }
}
