package ai.octryx.capisco.help;

import ai.octryx.capisco.i18n.service.ContentLanguages;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** Checks a help page request before anything touches the database. */
final class HelpPageRequests {

    static final Pattern SLUG = Pattern.compile("[a-z0-9-]{1,80}");
    static final int MAX_HTML = 1_000_000;
    static final int MAX_JSON = 2_000_000;
    private static final ObjectMapper JSON = new ObjectMapper();

    private HelpPageRequests() {
    }

    /** A language of the request after checking: trimmed title, JSON as text, cleaned HTML. */
    record CleanContent(String title, String draftJson, String draftHtml) {}

    /**
     * Checks slug, assignments and texts of a request and returns the cleaned
     * texts. A language whose title, JSON and HTML are all empty is left out.
     */
    static Map<String, CleanContent> validate(HelpApi.PageRequest request, ContentLanguages.Languages active) {
        if (request == null) throw HelpException.invalid("Body is required");
        if (request.slug() == null || !SLUG.matcher(request.slug()).matches()) {
            throw HelpException.invalid("Slug must be 1-80 characters a-z, 0-9 or -");
        }
        Set<String> seen = new LinkedHashSet<>();
        if (request.assignments() != null) {
            for (HelpApi.Assignment a : request.assignments()) {
                if (a == null || a.targetType() == null || a.targetId() == null)
                    throw HelpException.invalid("Assignment needs targetType and targetId");
                if (!seen.add(a.targetType() + ":" + a.targetId()))
                    throw HelpException.invalid(
                            "Assignment listed twice: " + a.targetType() + " " + a.targetId());
            }
        }
        Map<String, CleanContent> clean = new LinkedHashMap<>();
        if (request.contents() == null) return clean;
        List<String> unknown = ContentLanguages.unknownCodes(request.contents().keySet(), active);
        if (!unknown.isEmpty())
            throw HelpException.invalid(
                    "Unknown or inactive language: " + String.join(", ", unknown));
        for (var entry : request.contents().entrySet()) {
            HelpApi.ContentInput in = entry.getValue();
            String title = in == null || in.title() == null ? null : in.title().trim();
            String html = in == null || in.draftHtml() == null || in.draftHtml().isBlank() ? null : in.draftHtml();
            Object doc = in == null ? null : in.draftJson();
            if ((title == null || title.isEmpty()) && html == null && doc == null) continue;
            if (title == null || title.isEmpty())
                throw HelpException.invalid("Title is missing for language " + entry.getKey());
            if (title.length() > HelpPageContent.MAX_TITLE)
                throw HelpException.invalid(
                        "Title is longer than " + HelpPageContent.MAX_TITLE + " characters");
            if (html != null && html.length() > MAX_HTML)
                throw HelpException.invalid("Page content is too large");
            String docText = toJson(doc);
            if (docText != null && docText.length() > MAX_JSON)
                throw HelpException.invalid("Page content is too large");
            clean.put(entry.getKey(), new CleanContent(title, docText, HelpHtmlSanitizer.sanitize(html)));
        }
        return clean;
    }

    private static String toJson(Object value) {
        if (value == null) return null;
        try {
            return JSON.writeValueAsString(value);
        } catch (Exception e) {
            throw HelpException.invalid("draftJson is not valid JSON");
        }
    }
}
