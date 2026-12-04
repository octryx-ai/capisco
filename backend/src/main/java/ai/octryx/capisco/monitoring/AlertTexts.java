package ai.octryx.capisco.monitoring;

import java.util.*;
import java.util.function.BiFunction;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The words of an alert: translation keys {@code monitoring.alert.<AlertName>.title|text} with placeholders such as
 * {@code {{tenant}}}, {@code {{job}}}, {@code {{instance}}}, {@code {{service}}}, {@code {{pod}}}, {@code
 * {{alertname}}} and {@code {{severity}}}. An alert name without its own keys uses {@code monitoring.alert.generic.*},
 * and the stored row keeps the English text as fallback.
 */
final class AlertTexts {

    /** The alert names that have their own texts (Capisco's own). */
    static final Set<String> KNOWN = Set.of("CapiscoMetricsUnavailable");
    private static final Pattern NAME = Pattern.compile("[A-Za-z][A-Za-z0-9_]{0,100}");
    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{\\s*([A-Za-z]+)\\s*}}");

    /** (language, key) -> text, empty when the installation does not know the key. */
    private final BiFunction<String, String, Optional<String>> lookup;

    AlertTexts(BiFunction<String, String, Optional<String>> lookup) {
        this.lookup = lookup;
    }

    static String titleKey(String alertname) {
        return "monitoring.alert." + (KNOWN.contains(alertname) ? alertname : "generic") + ".title";
    }

    static String textKey(String alertname) {
        return "monitoring.alert." + (KNOWN.contains(alertname) ? alertname : "generic") + ".text";
    }

    static Map<String, String> params(String alertname, Map<String, String> labels, String tenantName) {
        var p = new LinkedHashMap<String, String>();
        p.put("alertname", alertname != null && NAME.matcher(alertname).matches() ? alertname : "?");
        for (String l : List.of("job", "instance", "service", "pod", "severity")) {
            String v = labels == null ? null : labels.get(l);
            if (v != null && !v.isBlank()) p.put(l, v.length() > 120 ? v.substring(0, 120) : v);
        }
        String tenant = labels == null ? null : labels.get("tenant");
        if (tenant != null) p.put("tenant", tenantName != null ? tenantName : tenant);
        return p;
    }

    /** The text of a key in a language, placeholders filled; falls back to English, then to the given default. */
    String text(String language, String key, Map<String, String> params, String fallback) {
        String raw = lookup.apply(language, key).or(() -> lookup.apply("en", key)).orElse(fallback);
        return fill(raw, params);
    }

    static String fill(String raw, Map<String, String> params) {
        if (raw == null) return null;
        Matcher m = PLACEHOLDER.matcher(raw);
        var out = new StringBuilder();
        while (m.find()) {
            String v = params == null ? null : params.get(m.group(1));
            m.appendReplacement(out, Matcher.quoteReplacement(v == null ? "–" : v));
        }
        m.appendTail(out);
        return out.toString();
    }

    /** English wording when even the generic key is missing (a fresh installation before the seed ran). */
    static String defaultTitle(Map<String, String> params) {
        return fill(params.containsKey("tenant") ? "Monitoring alert {{alertname}} ({{tenant}})" : "Monitoring alert {{alertname}}", params);
    }
}
