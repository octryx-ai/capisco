package ai.octryx.capisco.reports.brand;

import org.springframework.http.HttpStatus;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.reports.brand.ReportBrandService.*;

/** Checks and cleans the body of a report design. */
final class BrandValidation {

    private BrandValidation() {
    }

    static void validate(ReportBrandService.Request r) {
        List<String> problems = new ArrayList<>();
        if (r == null) throw invalid(List.of("body is required"));
        String name = r.name() == null ? "" : r.name().trim();
        if (name.isEmpty() || name.length() > 80) problems.add("name: 1-80 characters");
        if (r.colors() != null) {
            for (var e : r.colors().entrySet()) {
                if (e.getKey().equals("chartPalette")) {
                    if (!(e.getValue() instanceof List<?> list) || list.size() > 12
                            || list.stream().anyMatch(c -> c == null || !COLOR.matcher(String.valueOf(c)).matches())) {
                        problems.add("colors.chartPalette: up to 12 colours #rrggbb");
                    }
                } else if (!COLOR_KEYS.contains(e.getKey())) {
                    problems.add("colors." + e.getKey() + ": unknown colour");
                } else if (e.getValue() == null || !COLOR.matcher(String.valueOf(e.getValue())).matches()) {
                    problems.add("colors." + e.getKey() + ": must be #rrggbb");
                }
            }
        }
        if (r.font() != null && !FONT_KEYS.contains(r.font())) problems.add("font: unknown font");
        if (r.headingFont() != null && !FONT_KEYS.contains(r.headingFont())) problems.add("headingFont: unknown font");
        texts("footerText", r.footerText(), problems);
        texts("confidentialityText", r.confidentialityText(), problems);
        if (!problems.isEmpty()) throw invalid(problems);
    }

    private static void texts(String field, Map<String, String> texts, List<String> problems) {
        if (texts == null) return;
        for (var e : texts.entrySet()) {
            if (!LANGUAGE.matcher(e.getKey()).matches()) problems.add(field + "." + e.getKey() + ": unknown language code");
            if (e.getValue() != null && e.getValue().length() > MAX_TEXT) problems.add(field + "." + e.getKey() + ": at most " + MAX_TEXT + " characters");
        }
    }

    /** Plain text: control characters out, trimmed, empty languages dropped. */
    static Map<String, String> plain(Map<String, String> texts) {
        Map<String, String> out = new LinkedHashMap<>();
        if (texts == null) return out;
        texts.forEach((k, v) -> {
            String s = v == null ? "" : v.replaceAll("[\\p{Cntrl}&&[^\\n]]", "").trim();
            if (!s.isEmpty()) out.put(k, s);
        });
        return out;
    }

    static ReportBrandService.BrandException invalid(List<String> problems) {
        return new ReportBrandService.BrandException(HttpStatus.BAD_REQUEST, "report.brand.invalid", String.join("; ", problems),
                Map.of("problems", problems));
    }
}
