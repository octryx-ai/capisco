package ai.octryx.capisco.i18n;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.model.Namespace;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.repository.LanguageRepository;
import ai.octryx.capisco.i18n.repository.NamespaceRepository;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Carries the shipped English wording ({@link TranslationSeeds}) into the database on every start.
 * The seed fills gaps and refreshes untouched English source texts; it never overwrites a text a person changed.
 */
@Component
public class TranslationSeedInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(TranslationSeedInitializer.class);

    /** Only the source language ships; other languages are created and translated in the i18n module. */
    static final List<String> SEED_LANGUAGES = List.of("en");

    /** The one namespace not delivered before login; the sign-in screen needs every other one. */
    private static final Set<String> NOT_PUBLIC = Set.of("core");

    private static final Map<String, String> DISPLAY_NAMES = Map.of(
            "translation", "General Translations",
            "common", "Common UI Elements",
            "core", "Core System");

    private final TranslationRepository translationRepository;
    private final LanguageRepository languageRepository;
    private final NamespaceRepository namespaceRepository;
    private final ObjectMapper mapper;

    public TranslationSeedInitializer(TranslationRepository translationRepository,
                                      LanguageRepository languageRepository,
                                      NamespaceRepository namespaceRepository,
                                      ObjectMapper mapper) {
        this.translationRepository = translationRepository;
        this.languageRepository = languageRepository;
        this.namespaceRepository = namespaceRepository;
        this.mapper = mapper;
    }

    @Override
    @Transactional
    public void run(String... args) {
        int added = 0;
        int kept = 0;
        List<JsonNode> seeds = new ArrayList<>();
        for (String language : SEED_LANGUAGES) {
            JsonNode seed = read(language);
            if (seed != null) seeds.add(seed);
        }
        backfillStatus(shipped(seeds));
        for (JsonNode seed : seeds) {
            Result result = apply(seed);
            added += result.added();
            kept += result.kept();
        }
        if (added > 0) {
            log.info("Translation seed: {} entries added, {} already present and left untouched",
                    added, kept);
        } else {
            log.info("Translation seed: nothing to add, {} entries already present", kept);
        }
    }

    private JsonNode read(String language) {
        try {
            JsonNode seed = TranslationSeeds.load(mapper, language);
            // Not fatal: without a seed the application starts with whatever text the database holds.
            if (seed == null) log.warn("Translation seed for {} not found on the classpath - skipped", language);
            return seed;
        } catch (Exception cannotRead) {
            log.warn("Translation seed for {} could not be read: {}", language, cannotRead.getMessage());
            return null;
        }
    }

    /** Insert what is missing for one language. Returns what was done. */
    private Result apply(JsonNode seed) {
        String code = seed.path("languageCode").asText(null);
        String name = seed.path("languageName").asText(null);
        JsonNode translations = seed.path("translations");
        if (code == null || name == null || !translations.isObject()) {
            log.warn("Translation seed without languageCode, languageName or translations - skipped");
            return new Result(0, 0);
        }

        ensureLanguage(code, name);

        // One read for the whole language: a per-key lookup over thousands of keys makes a start slow.
        boolean english = TranslationStatus.SOURCE_LANGUAGE.equals(code);
        Map<String, TranslationEntry> rows = new HashMap<>();
        for (TranslationEntry entry : translationRepository.findByLanguageCode(code)) {
            rows.put(entry.getTranslationKey(), entry);
        }
        Set<String> present = new HashSet<>(rows.keySet());
        // Translations of the other languages are fingerprinted with the English source they belong to.
        Map<String, String> sourceHash = new HashMap<>();
        if (!english) {
            for (TranslationEntry en : translationRepository.findByLanguageCode(TranslationStatus.SOURCE_LANGUAGE)) {
                sourceHash.put(en.getTranslationKey(), TranslationStatus.hash(en.getTranslationValue()));
            }
        }
        List<TranslationEntry> changed = new ArrayList<>();

        List<TranslationEntry> fresh = new ArrayList<>();
        int kept = 0;
        for (Iterator<String> spaces = translations.fieldNames(); spaces.hasNext(); ) {
            String namespace = spaces.next();
            JsonNode entries = translations.get(namespace);
            if (!entries.isObject()) continue;
            ensureNamespace(namespace);
            for (Iterator<String> keys = entries.fieldNames(); keys.hasNext(); ) {
                String key = keys.next();
                String text = entries.get(key).asText();
                if (!present.add(key)) {
                    // English is the source and ships with the code: a changed source text of a release replaces the
                    // old one (its translations then show as outdated) - unless a person changed it by hand.
                    TranslationEntry row = rows.get(key);
                    if (english && row != null && !TranslationStatus.MANUAL.equals(row.getStatus())
                            && !text.equals(row.getTranslationValue())) {
                        row.setTranslationValue(text);
                        row.setStatus(TranslationStatus.SOURCE);
                        changed.add(row);
                    } else {
                        kept++;
                    }
                    continue;
                }
                TranslationEntry entry = new TranslationEntry(code, key, text, namespace);
                entry.setStatus(english ? TranslationStatus.SOURCE : TranslationStatus.MACHINE);
                if (!english) entry.setSourceHash(sourceHash.get(key));
                entry.setUpdatedBy("release");
                fresh.add(entry);
            }
        }
        if (!fresh.isEmpty()) {
            translationRepository.saveAll(fresh);
        }
        if (!changed.isEmpty()) {
            translationRepository.saveAll(changed);
            log.info("Translation seed: {} English source texts changed with this release", changed.size());
        }
        return new Result(fresh.size(), kept);
    }

    /** Rows from before the status existed: English becomes the source, other rows machine translations. */
    private void backfillStatus(Map<String, Map<String, String>> shippedByLanguage) {
        Map<String, String> shipped = shippedByLanguage.getOrDefault(TranslationStatus.SOURCE_LANGUAGE, Map.of());
        Map<String, String> english = new HashMap<>();
        List<TranslationEntry> fix = new ArrayList<>();
        for (TranslationEntry en : translationRepository.findByLanguageCode(TranslationStatus.SOURCE_LANGUAGE)) {
            english.put(en.getTranslationKey(), TranslationStatus.hash(en.getTranslationValue()));
            if (en.getStatus() == null) {
                // An English text that differs from the shipped one was changed by a person in this installation:
                // it is kept as manual, otherwise the release would overwrite it right away.
                String release = shipped.get(en.getTranslationKey());
                en.setStatus(release != null && !release.equals(en.getTranslationValue()) ? TranslationStatus.MANUAL : TranslationStatus.SOURCE);
                fix.add(en);
            }
        }
        for (TranslationEntry e : translationRepository.findAll()) {
            if (e.getStatus() != null || TranslationStatus.SOURCE_LANGUAGE.equals(e.getLanguageCode())) continue;
            // Same rule for every language: what differs from the shipped text was written by a person here.
            String release = shippedByLanguage.getOrDefault(e.getLanguageCode(), Map.of()).get(e.getTranslationKey());
            boolean edited = release != null && !release.equals(e.getTranslationValue());
            e.setStatus(edited ? TranslationStatus.MANUAL : TranslationStatus.MACHINE);
            e.setSourceHash(english.get(e.getTranslationKey()));
            fix.add(e);
        }
        if (!fix.isEmpty()) {
            translationRepository.saveAll(fix);
            log.info("Translation status backfilled for {} entries", fix.size());
        }
    }

    /** language -> key -> text as shipped with this release. */
    private static Map<String, Map<String, String>> shipped(List<JsonNode> seeds) {
        Map<String, Map<String, String>> shipped = new HashMap<>();
        for (JsonNode seed : seeds) {
            Map<String, String> texts = shipped.computeIfAbsent(seed.path("languageCode").asText(), k -> new HashMap<>());
            seed.path("translations").fields().forEachRemaining(ns ->
                    ns.getValue().fields().forEachRemaining(k -> texts.put(k.getKey(), k.getValue().asText())));
        }
        return shipped;
    }

    private void ensureLanguage(String code, String name) {
        if (languageRepository.existsByLanguageCode(code)) return;
        Language language = new Language(code, name, true);
        // The first language becomes the default so a fresh installation has one; an existing choice stays.
        language.setDefaultLanguage(languageRepository.findByDefaultLanguageTrue().isEmpty());
        languageRepository.save(language);
        log.info("Translation seed: language {} ({}) created", code, name);
    }

    private void ensureNamespace(String key) {
        Optional<Namespace> present = namespaceRepository.findByNamespaceKey(key);
        if (present.isPresent()) return; // visibility is an administrator's call
        namespaceRepository.save(new Namespace(
                key,
                DISPLAY_NAMES.getOrDefault(key, key),
                "Created from the shipped translation seed",
                !NOT_PUBLIC.contains(key)));
        log.info("Translation seed: namespace {} created", key);
    }

    /** What one language seed did: rows written, rows found and left alone. */
    private record Result(int added, int kept) { }
}
