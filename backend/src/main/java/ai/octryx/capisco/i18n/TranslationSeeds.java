package ai.octryx.capisco.i18n;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import java.io.IOException;
import java.io.InputStream;
import java.util.Iterator;
import java.util.Map;
import java.util.TreeMap;

/**
 * Reads the shipped seed of one language from {@code i18n/<lang>/<namespace>/<area>.json} (flat key -> text maps).
 * Files are merged in path order into {@code {languageCode, languageName, translations: {namespace: {key: text}}}}.
 */
public final class TranslationSeeds {

    static final String ROOT = "i18n/";
    static final Map<String, String> LANGUAGE_NAMES = Map.of("en", "English");

    private TranslationSeeds() {
    }

    /** The merged seed of a language, or null when none ships; a key in two files fails loudly. */
    public static ObjectNode load(ObjectMapper mapper, String languageCode) throws IOException {
        Resource[] files = files(languageCode);
        if (files.length == 0) return null;
        ObjectNode seed = mapper.createObjectNode();
        seed.put("languageCode", languageCode);
        seed.put("languageName", LANGUAGE_NAMES.getOrDefault(languageCode, languageCode));
        ObjectNode translations = seed.putObject("translations");
        for (Resource file : files) {
            String namespace = namespaceOf(file, languageCode);
            ObjectNode target = translations.has(namespace)
                    ? (ObjectNode) translations.get(namespace) : translations.putObject(namespace);
            JsonNode texts;
            try (InputStream in = file.getInputStream()) {
                texts = mapper.readTree(in);
            }
            for (Iterator<Map.Entry<String, JsonNode>> it = texts.fields(); it.hasNext(); ) {
                Map.Entry<String, JsonNode> e = it.next();
                if (target.has(e.getKey())) {
                    throw new IOException("Seed key " + e.getKey() + " appears twice (" + file.getFilename() + ")");
                }
                target.set(e.getKey(), e.getValue());
            }
        }
        return seed;
    }

    /** The seed files of a language, sorted by namespace and file name for a deterministic merge. */
    static Resource[] files(String languageCode) throws IOException {
        Resource[] found = new PathMatchingResourcePatternResolver(TranslationSeeds.class.getClassLoader())
                .getResources("classpath*:" + ROOT + languageCode + "/*/*.json");
        Map<String, Resource> unique = new TreeMap<>();
        for (Resource r : found) unique.putIfAbsent(namespaceOf(r, languageCode) + "/" + r.getFilename(), r);
        return unique.values().toArray(Resource[]::new);
    }

    private static String namespaceOf(Resource file, String languageCode) {
        try {
            String path = file.getURL().toString();
            String marker = ROOT + languageCode + "/";
            String rest = path.substring(path.lastIndexOf(marker) + marker.length());
            return rest.substring(0, rest.indexOf('/'));
        } catch (IOException e) {
            throw new IllegalStateException("Unreadable seed location " + file, e);
        }
    }
}
