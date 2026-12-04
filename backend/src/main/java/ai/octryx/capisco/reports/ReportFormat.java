package ai.octryx.capisco.reports;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Small text and file helpers of the reports: names, version labels, JSON, hashes and the PDF page count. */
final class ReportFormat {

    static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern LANGUAGE = Pattern.compile("[a-z]{2,3}(-[A-Za-z]{2})?");
    private static final Pattern PAGES = Pattern.compile("<<(?:(?!>>).){0,400}?/Type\\s*/Pages\\b(?:(?!>>).){0,400}?>>", Pattern.DOTALL);
    private static final Pattern COUNT = Pattern.compile("/Count\\s+(\\d{1,7})");

    private ReportFormat() {
    }

    static java.time.ZoneId zoneOr(String requested, java.time.ZoneId fallback) {
        if (requested == null || requested.isBlank()) return fallback;
        try {
            return java.time.ZoneId.of(requested.trim());
        } catch (java.time.DateTimeException e) {
            return fallback;
        }
    }

    static Integer countPages(Path file) throws IOException {
        String text = new String(Files.readAllBytes(file), StandardCharsets.ISO_8859_1);
        Matcher m = PAGES.matcher(text);
        int best = -1;
        while (m.find()) {
            Matcher c = COUNT.matcher(m.group());
            if (c.find()) best = Math.max(best, Integer.parseInt(c.group(1)));
        }
        return best < 0 ? null : best;
    }

    static String filename(String title, Map<String, Object> parameters) {
        String base = slug(title);
        for (Object v : parameters.values()) {
            if (v instanceof Map<?, ?> m && m.get("range") != null && m.get("from") != null) {
                base = base + "-" + m.get("from");
                break;
            }
        }
        return (base.isEmpty() ? "report" : base) + ".pdf";
    }

    static String periodText(Map<String, Object> parameters) {
        for (Object v : parameters.values()) {
            if (v instanceof Map<?, ?> m && m.get("range") != null) return m.get("from") + ".." + m.get("to");
        }
        return null;
    }

    static String slug(String text) {
        String s = text == null ? "" : text.trim().toLowerCase(java.util.Locale.ROOT)
                .replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss");
        s = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        s = s.replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        return s.length() > 80 ? s.substring(0, 80) : s;
    }

    static String label(Integer version) {
        if (version == null || version <= 0) return "0.0";
        return version >= 1000 ? (version / 1000) + ".0" : "0." + version;
    }

    static String language(String requested) {
        return requested != null && LANGUAGE.matcher(requested).matches() ? requested : "en";
    }

    static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static JsonNode read(String text) {
        try {
            return JSON.readTree(text);
        } catch (Exception e) {
            return JSON.createObjectNode();
        }
    }

    static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
