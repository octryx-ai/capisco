package ai.octryx.capisco.reports;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Resolves a report's parameters against its layout: defaults, tenant reach (downward only) and period presets in
 * the report's time zone; the result is what the print view shows and the {@code report.*} values the queries read.
 */
public final class ReportParameters {

    /** The zone when neither the caller nor {@code app.default-time-zone} names one. */
    public static final ZoneId DEFAULT_ZONE = ZoneId.of("UTC");
    static final int MAX_TEXT = 200;
    static final long MAX_PERIOD_DAYS = 3 * 366;
    static final Set<String> PRESETS = Set.of("today", "yesterday", "last7Days", "last30Days", "currentWeek",
            "previousWeek", "currentMonth", "previousMonth", "currentQuarter", "previousQuarter", "currentYear",
            "previousYear");

    /** What the resolution needs to know about the caller's tenants. */
    public interface TenantScope {
        /** Visible tenant ids; empty Optional = unrestricted. */
        Optional<Set<Long>> visibleTenantIds();

        /** The caller's own tenant, null when none. */
        Long ownTenantId();

        String tenantName(Long id);
    }

    /**
     * @param parameters name -> resolved value (as shown)
     * @param values     page values for the queries ({@code report.<name>}, period also {@code .from}/{@code .to})
     * @param tenantId   the value of the first tenant parameter (null = none or all visible) - selects the design
     */
    public record Resolved(Map<String, Object> parameters, Map<String, Object> values, Long tenantId) {
    }

    /** Requested values that cannot be used (HTTP 400). */
    public static final class Invalid extends RuntimeException {
        private final List<String> problems;

        public Invalid(List<String> problems) {
            super(String.join("; ", problems));
            this.problems = List.copyOf(problems);
        }

        public List<String> problems() {
            return problems;
        }
    }

    private ReportParameters() {
    }

    public static Resolved resolve(List<JsonNode> definitions, Map<String, Object> requested, String language,
                                   Clock clock, TenantScope scope) {
        return resolve(definitions, requested, language, clock, DEFAULT_ZONE, scope);
    }

    /** As above, with the period presets ("today", "previousMonth", ...) computed in {@code zone}. */
    public static Resolved resolve(List<JsonNode> definitions, Map<String, Object> requested, String language,
                                   Clock clock, ZoneId zone, TenantScope scope) {
        Map<String, Object> given = requested == null ? Map.of() : requested;
        List<String> problems = new ArrayList<>();
        Map<String, JsonNode> byName = new LinkedHashMap<>();
        for (JsonNode d : definitions) byName.put(d.path("name").asText(""), d);
        for (String name : given.keySet()) {
            if (!byName.containsKey(name)) problems.add(name + ": unknown parameter");
        }
        Map<String, Object> parameters = new LinkedHashMap<>();
        Map<String, Object> values = new LinkedHashMap<>();
        Long tenantId = null;
        boolean tenantSeen = false;
        LocalDate today = LocalDate.now(clock.withZone(zone == null ? DEFAULT_ZONE : zone));
        for (JsonNode d : definitions) {
            String name = d.path("name").asText("");
            String type = d.path("type").asText("");
            Object raw = given.containsKey(name) ? given.get(name) : defaultOf(d);
            if (isEmpty(raw)) {
                if (d.path("required").asBoolean(false) && !"tenant".equals(type)) problems.add(name + ": a value is required");
                if (!"tenant".equals(type)) {
                    parameters.put(name, null);
                    values.put("report." + name, "");
                    continue;
                }
            }
            try {
                switch (type) {
                    case "tenant" -> {
                        Map<String, Object> t = tenant(raw, scope);
                        parameters.put(name, t);
                        values.put("report." + name, t.get("id") == null ? "" : t.get("id"));
                        if (!tenantSeen) {
                            tenantId = (Long) t.get("id");
                            tenantSeen = true;
                        }
                    }
                    case "period" -> {
                        Map<String, Object> p = period(raw, today, language);
                        parameters.put(name, p);
                        values.put("report." + name, p.get("range"));
                        values.put("report." + name + ".from", p.get("from"));
                        values.put("report." + name + ".to", p.get("to"));
                    }
                    case "text" -> {
                        String s = String.valueOf(raw);
                        if (s.length() > MAX_TEXT) throw new IllegalArgumentException("at most " + MAX_TEXT + " characters");
                        parameters.put(name, s);
                        values.put("report." + name, s);
                    }
                    case "number" -> {
                        BigDecimal n = number(raw, d);
                        Object shown = n.stripTrailingZeros().scale() <= 0 ? (Object) n.toBigInteger() : n;
                        parameters.put(name, shown);
                        values.put("report." + name, shown);
                    }
                    case "date" -> {
                        String date = date(raw, today).toString();
                        parameters.put(name, date);
                        values.put("report." + name, date);
                    }
                    case "select" -> {
                        String s = String.valueOf(raw);
                        boolean known = false;
                        for (JsonNode o : d.path("options")) known |= s.equals(o.path("value").asText());
                        if (!known) throw new IllegalArgumentException("not one of the options");
                        parameters.put(name, s);
                        values.put("report." + name, s);
                    }
                    case "boolean" -> {
                        String s = String.valueOf(raw).trim().toLowerCase(Locale.ROOT);
                        if (!s.equals("true") && !s.equals("false")) throw new IllegalArgumentException("must be true or false");
                        parameters.put(name, Boolean.valueOf(s));
                        values.put("report." + name, Boolean.valueOf(s));
                    }
                    default -> problems.add(name + ": unknown type \"" + type + "\"");
                }
            } catch (IllegalArgumentException e) {
                problems.add(name + ": " + e.getMessage());
            }
        }
        if (!problems.isEmpty()) throw new Invalid(problems);
        return new Resolved(parameters, values, tenantId);
    }

    private static Object defaultOf(JsonNode d) {
        JsonNode v = d.get("default");
        if (v == null || v.isNull()) return "tenant".equals(d.path("type").asText()) ? "user" : null;
        if (v.isObject()) {
            Map<String, Object> m = new LinkedHashMap<>();
            v.fields().forEachRemaining(e -> m.put(e.getKey(), e.getValue().asText()));
            return m;
        }
        if (v.isNumber()) return v.decimalValue();
        if (v.isBoolean()) return v.booleanValue();
        return v.asText();
    }

    private static boolean isEmpty(Object v) {
        return v == null || (v instanceof String s && s.isBlank());
    }

    // ---------------------------------------------------------------- tenant

    private static Map<String, Object> tenant(Object raw, TenantScope scope) {
        Optional<Set<Long>> visible = scope.visibleTenantIds();
        Long id;
        String text = raw == null ? "user" : String.valueOf(raw).trim();
        if (text.isEmpty() || text.equals("user")) {
            id = scope.ownTenantId();
        } else if (text.equals("all")) {
            id = null;
        } else if (text.matches("\\d{1,18}")) {
            id = Long.valueOf(text);
        } else {
            throw new IllegalArgumentException("must be a tenant id, \"user\" or \"all\"");
        }
        if (id != null && visible.isPresent() && !visible.get().contains(id)) {
            throw new AccessDeniedException("The tenant " + id + " is outside your tenants.");
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", id);
        out.put("name", id == null ? null : scope.tenantName(id));
        return out;
    }

    // ---------------------------------------------------------------- period

    static Map<String, Object> period(Object raw, LocalDate today, String language) {
        LocalDate from;
        LocalDate to;
        String preset;
        if (raw instanceof Map<?, ?> m) {
            preset = "custom";
            from = parseDate(m.get("from"), "from");
            to = parseDate(m.get("to"), "to");
            if (!from.isBefore(to)) throw new IllegalArgumentException("from must be before to");
            if (ChronoUnit.DAYS.between(from, to) > MAX_PERIOD_DAYS) throw new IllegalArgumentException("at most 3 years");
        } else {
            preset = String.valueOf(raw).trim();
            if (!PRESETS.contains(preset)) throw new IllegalArgumentException("unknown period \"" + preset + "\"");
            LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            LocalDate month = today.withDayOfMonth(1);
            LocalDate quarter = LocalDate.of(today.getYear(), ((today.getMonthValue() - 1) / 3) * 3 + 1, 1);
            LocalDate year = today.withDayOfYear(1);
            switch (preset) {
                case "today" -> { from = today; to = today.plusDays(1); }
                case "yesterday" -> { from = today.minusDays(1); to = today; }
                case "last7Days" -> { from = today.minusDays(7); to = today; }
                case "last30Days" -> { from = today.minusDays(30); to = today; }
                case "currentWeek" -> { from = monday; to = monday.plusWeeks(1); }
                case "previousWeek" -> { from = monday.minusWeeks(1); to = monday; }
                case "currentMonth" -> { from = month; to = month.plusMonths(1); }
                case "previousMonth" -> { from = month.minusMonths(1); to = month; }
                case "currentQuarter" -> { from = quarter; to = quarter.plusMonths(3); }
                case "previousQuarter" -> { from = quarter.minusMonths(3); to = quarter; }
                case "currentYear" -> { from = year; to = year.plusYears(1); }
                default -> { from = year.minusYears(1); to = year; }
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("preset", preset);
        out.put("from", from.toString());
        out.put("to", to.toString());
        out.put("range", "between " + from + " and " + to);
        out.put("label", label(from, to, language));
        return out;
    }

    /** The period as a reader reads it in the report's language: month name, quarter, year or medium-format dates. */
    static String label(LocalDate from, LocalDate to, String language) {
        Locale locale = locale(language);
        LocalDate last = to.minusDays(1);
        if (from.getDayOfMonth() == 1 && to.equals(from.plusMonths(1))) {
            return from.getMonth().getDisplayName(TextStyle.FULL_STANDALONE, locale) + " " + from.getYear();
        }
        if (from.getDayOfMonth() == 1 && (from.getMonthValue() - 1) % 3 == 0 && to.equals(from.plusMonths(3))) {
            return "Q" + ((from.getMonthValue() - 1) / 3 + 1) + " " + from.getYear();
        }
        if (from.getDayOfYear() == 1 && to.equals(from.plusYears(1))) {
            return String.valueOf(from.getYear());
        }
        DateTimeFormatter f = DateTimeFormatter.ofLocalizedDate(java.time.format.FormatStyle.MEDIUM).withLocale(locale);
        return from.equals(last) ? f.format(from) : f.format(from) + " – " + f.format(last);
    }

    /** The report language as a locale; English for a missing or unreadable tag. */
    static Locale locale(String language) {
        if (language == null || language.isBlank()) return Locale.ENGLISH;
        Locale locale = Locale.forLanguageTag(language.trim().replace('_', '-'));
        return locale.getLanguage().isEmpty() ? Locale.ENGLISH : locale;
    }

    private static LocalDate parseDate(Object v, String what) {
        try {
            return LocalDate.parse(String.valueOf(v).trim());
        } catch (Exception e) {
            throw new IllegalArgumentException(what + " must be a date YYYY-MM-DD");
        }
    }

    private static LocalDate date(Object raw, LocalDate today) {
        String s = String.valueOf(raw).trim();
        if (s.equals("today")) return today;
        if (s.equals("yesterday")) return today.minusDays(1);
        return parseDate(s, "the value");
    }

    private static BigDecimal number(Object raw, JsonNode d) {
        BigDecimal n;
        try {
            n = raw instanceof BigDecimal b ? b : new BigDecimal(String.valueOf(raw).trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("must be a number");
        }
        if (d.path("integer").asBoolean(false) && n.stripTrailingZeros().scale() > 0) throw new IllegalArgumentException("must be a whole number");
        if (d.has("min") && n.compareTo(d.path("min").decimalValue()) < 0) throw new IllegalArgumentException("must be at least " + d.path("min").asText());
        if (d.has("max") && n.compareTo(d.path("max").decimalValue()) > 0) throw new IllegalArgumentException("must be at most " + d.path("max").asText());
        return n;
    }
}
