package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * {@code translationMissing}: a {@code t:} key without a translation in an active language. Missing in the default
 * language is an error (EVERYBODY sees the bare key); missing only in a further language is a hint.
 */
final class TranslationRule {

    private TranslationRule() {
    }

    /**
     * All {@code t:} keys of the layout -> where each first occurs. Deliberately across the whole document: a text
     * that BEGINS with {@code t:} is nowhere anything but a key ("begins with", or every "font: 18px" would count).
     */
    static Map<String, String> keysOf(JsonNode layout) {
        Map<String, String> found = new LinkedHashMap<>();
        walk(layout, "layout", found);
        return found;
    }

    private static void walk(JsonNode node, String path, Map<String, String> found) {
        if (node == null) return;
        if (node.isTextual()) {
            String s = node.textValue();
            if (s.startsWith("t:")) {
                String key = Js.trim(s.substring(2));
                if (!key.isEmpty()) found.putIfAbsent(key, path);
            }
            // Embedded JSON holds keys too (rows, columnConfigs).
            JsonNode data = Js.asData(node);
            if (Js.isContainer(data)) walk(data, path, found);
            return;
        }
        if (node.isArray()) {
            for (int i = 0; i < node.size(); i++) walk(node.get(i), path + "[" + i + "]", found);
            return;
        }
        if (!node.isObject()) return;
        for (Map.Entry<String, JsonNode> e : Js.entries(node)) walk(e.getValue(), path + "." + e.getKey(), found);
    }

    static void check(CheckInput in, List<Finding> out) {
        List<PageCheckContext.Language> languages = in.context().languages();
        Map<String, List<String>> existing = in.context().translations();
        if (languages == null || languages.isEmpty() || existing == null) return;

        Map<String, Set<String>> present = new HashMap<>();
        for (PageCheckContext.Language language : languages) {
            List<String> keys = existing.get(language.code());
            present.put(language.code(), keys == null ? Set.of() : new HashSet<>(keys));
        }

        for (Map.Entry<String, String> e : keysOf(in.layout()).entrySet()) {
            String key = e.getKey();
            List<PageCheckContext.Language> missing = new ArrayList<>();
            for (PageCheckContext.Language language : languages) {
                Set<String> keys = present.get(language.code());
                if (keys == null || !keys.contains(key)) missing.add(language);
            }
            if (missing.isEmpty()) continue;
            boolean inDefault = missing.stream().anyMatch(l -> Boolean.TRUE.equals(l.isDefault()));
            List<String> names = new ArrayList<>();
            for (PageCheckContext.Language l : missing) names.add(l.name() != null ? l.name() : l.code());
            out.add(Finding.forPage("translationMissing", inDefault ? Finding.ERROR : Finding.HINT,
                    "translation:" + e.getValue() + ":" + key, "pageCheck.static.translationMissing",
                    Finding.values("key", key, "languages", String.join(", ", names)), e.getValue()));
        }
    }
}
