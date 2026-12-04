package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.i18n.TranslationSeeds;

import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The English message of a finding, read from the same seed file the builder's report uses ({@code i18n/en/}, keys
 * {@code pageCheck.static.*}). Keeping no second copy means the texts cannot drift apart.
 */
final class Messages {

    private Messages() {
    }

    private static final String PREFIX = "pageCheck.static.";
    private static final Pattern SLOT = Pattern.compile("\\{\\{\\s*([A-Za-z0-9_]+)\\s*\\}\\}");

    /** Loaded on first use, once per JVM. */
    private static final class Templates {
        static final Map<String, String> BY_KEY = load();
    }

    static String render(String textKey, Map<String, Object> values) {
        String template = Templates.BY_KEY.get(textKey);
        if (template == null) {
            // Without the seed file the finding still says what it is about.
            return textKey + " " + values;
        }
        Matcher m = SLOT.matcher(template);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            Object value = values.get(m.group(1));
            String text = value == null ? m.group() : value instanceof Number n ? Js.numberToString(n.doubleValue())
                    : String.valueOf(value);
            m.appendReplacement(out, Matcher.quoteReplacement(text));
        }
        m.appendTail(out);
        return out.toString();
    }

    private static Map<String, String> load() {
        Map<String, String> templates = new HashMap<>();
        try {
            JsonNode seed = TranslationSeeds.load(new ObjectMapper(), "en");
            if (seed == null) return templates;
            JsonNode texts = seed.path("translations").path("translation");
            texts.properties().forEach(e -> {
                if (e.getKey().startsWith(PREFIX) && e.getValue().isTextual()) {
                    templates.put(e.getKey(), e.getValue().textValue());
                }
            });
        } catch (Exception unreadable) {
            // A broken seed file is the i18n check's business; the findings themselves stay correct.
        }
        return templates;
    }
}
