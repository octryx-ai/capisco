package ai.octryx.capisco.help;

import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.model.TranslationUsage;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.repository.TranslationUsageRepository;
import ai.octryx.capisco.i18n.sync.LanguageSyncService;
import ai.octryx.capisco.i18n.sync.TextRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Help pages in the language management. Help is written in English only. */
@Service
public class HelpTranslations {

    private static final Logger log = LoggerFactory.getLogger(HelpTranslations.class);
    static final String OWNER = "help";

    private final TranslationRepository translations;
    private final TranslationUsageRepository usages;
    private final TextRegistry registry;
    private final LanguageSyncService sync;

    public HelpTranslations(TranslationRepository translations, TranslationUsageRepository usages,
                            TextRegistry registry, LanguageSyncService sync) {
        this.translations = translations;
        this.usages = usages;
        this.registry = registry;
        this.sync = sync;
    }

    public static String jobId(String pageUuid) {
        return "help:" + pageUuid;
    }

    // ------------------------------------------------------------------ Registering the English source

    /**
     * The English page was published: its texts become the source keys. Texts that were rewritten take their
     * translations along to their new key ({@link HelpTexts#edits}), so they show "source changed".
     */
    @Transactional
    public void register(HelpPage page, String oldTitle, String oldHtml, String title, String html) {
        List<HelpTexts.Text> before = HelpTexts.texts(oldTitle, oldHtml);
        List<HelpTexts.Text> after = HelpTexts.texts(title, html);
        Map<String, String> keyByLocation = new HashMap<>();
        for (TranslationUsage u : usages.findByOwnerTypeAndOwnerId(OWNER, String.valueOf(page.getId()))) {
            keyByLocation.put(u.getLocation(), u.getTranslationKey());
        }
        Map<String, String> moves = new LinkedHashMap<>();
        HelpTexts.edits(before, after).forEach((from, to) -> moves.put(
                keyByLocation.getOrDefault(from, TextRegistry.helpKey(page.getSlug(), from)), TextRegistry.helpKey(page.getSlug(), to)));
        int changed = registry.registerHelp(page.getId(), page.getSlug(), HelpTexts.byLocation(after), moves);
        if (changed > 0 || !moves.isEmpty()) {
            log.info("Help page {}: {} English texts new or changed, {} rewritten texts keep their translations", page.getSlug(), changed, moves.size());
        }
    }

    /** The page is gone: its texts are no longer used by it (the texts themselves stay, like those of a page). */
    @Transactional
    public void unregister(HelpPage page) {
        registry.registerHelp(page.getId(), page.getSlug(), Map.of(), Map.of());
    }

    // ------------------------------------------------------------------ Translating

    /**
     * Translates the texts of one page into the given languages (missing ones and machine translations of a changed
     * English text; with force all machine translations). Same worker and rules as the language synchronisation; a job
     * that is still running is returned as it is.
     */
    public LanguageSyncService.Job translate(HelpPage page, List<String> languages, boolean force) {
        List<String> keys = keys(page.getId());
        if (keys.isEmpty()) throw HelpException.invalid("Publish the English page first - translations follow the published text");
        return sync.startKeys(jobId(page.getUuid()), languages, keys, force);
    }

    public LanguageSyncService.Job job(String pageUuid) {
        return sync.job(jobId(pageUuid));
    }

    /** After the transaction that published the page: translate it in the background, if a translator is there. */
    public void translateAfterCommit(HelpPage page, List<String> languages) {
        Runnable start = () -> {
            try {
                if (!languages.isEmpty()) translate(page, languages, false);
            } catch (IllegalStateException | HelpException | IllegalArgumentException notNow) {
                // No translator, or nothing to translate: the language management's synchronisation does it later.
                log.debug("Help page {} not translated after publishing: {}", page.getSlug(), notNow.getMessage());
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    start.run();
                }
            });
        } else {
            start.run();
        }
    }

    // ------------------------------------------------------------------ Status

    /** The keys this page's published English uses. */
    public List<String> keys(Long pageId) {
        return usages.findByOwnerTypeAndOwnerId(OWNER, String.valueOf(pageId)).stream()
                .map(TranslationUsage::getTranslationKey).distinct().toList();
    }

    /** Counts per language for one page. */
    @Transactional(readOnly = true)
    public Map<String, HelpApi.TextCounts> counts(Long pageId, Collection<String> languages) {
        List<String> keys = keys(pageId);
        Map<String, HelpApi.TextCounts> out = new LinkedHashMap<>();
        if (keys.isEmpty()) {
            for (String l : languages) out.put(l, HelpApi.TextCounts.NONE);
            return out;
        }
        Map<String, TranslationEntry> english = byKey(translations.findByLanguageCodeAndTranslationKeyIn(TranslationStatus.SOURCE_LANGUAGE, keys));
        for (String language : languages) {
            Map<String, TranslationEntry> target = TranslationStatus.SOURCE_LANGUAGE.equals(language) ? english
                    : byKey(translations.findByLanguageCodeAndTranslationKeyIn(language, keys));
            out.put(language, count(english, target, TranslationStatus.SOURCE_LANGUAGE.equals(language)));
        }
        return out;
    }

    /** Counts per page and language for the list of all pages - two queries for all of them. */
    @Transactional(readOnly = true)
    public Map<Long, Map<String, HelpApi.TextCounts>> countsOfAll(Collection<String> languages) {
        Map<Long, List<String>> keysByPage = new HashMap<>();
        for (TranslationUsage u : usages.findByOwnerType(OWNER)) {
            try {
                keysByPage.computeIfAbsent(Long.valueOf(u.getOwnerId()), id -> new ArrayList<>()).add(u.getTranslationKey());
            } catch (NumberFormatException ignored) {
                // not ours
            }
        }
        Map<String, Map<String, TranslationEntry>> byLanguage = new HashMap<>();
        for (TranslationEntry e : translations.findByNamespace(TextRegistry.HELP_NAMESPACE)) {
            byLanguage.computeIfAbsent(e.getLanguageCode(), l -> new HashMap<>()).put(e.getTranslationKey(), e);
        }
        Map<String, TranslationEntry> allEnglish = byLanguage.getOrDefault(TranslationStatus.SOURCE_LANGUAGE, Map.of());
        Map<Long, Map<String, HelpApi.TextCounts>> out = new HashMap<>();
        for (var page : keysByPage.entrySet()) {
            Map<String, TranslationEntry> english = new HashMap<>();
            for (String k : page.getValue()) if (allEnglish.containsKey(k)) english.put(k, allEnglish.get(k));
            Map<String, HelpApi.TextCounts> perLanguage = new LinkedHashMap<>();
            for (String language : languages) {
                boolean source = TranslationStatus.SOURCE_LANGUAGE.equals(language);
                perLanguage.put(language, count(english, source ? english : byLanguage.getOrDefault(language, Map.of()), source));
            }
            out.put(page.getKey(), perLanguage);
        }
        return out;
    }

    private static HelpApi.TextCounts count(Map<String, TranslationEntry> english, Map<String, TranslationEntry> target, boolean source) {
        if (source) return new HelpApi.TextCounts(english.size(), english.size(), 0, 0, 0, 0, 0);
        int translated = 0, machine = 0, manual = 0, missing = 0, outdated = 0, manualOutdated = 0;
        for (var e : english.entrySet()) {
            TranslationEntry t = target.get(e.getKey());
            if (t == null) {
                missing++;
                continue;
            }
            translated++;
            boolean changed = !TranslationStatus.hash(e.getValue().getTranslationValue()).equals(t.getSourceHash());
            if (TranslationStatus.MANUAL.equals(t.getStatus())) {
                manual++;
                if (changed) manualOutdated++;
            } else {
                machine++;
                if (changed) outdated++;
            }
        }
        return new HelpApi.TextCounts(english.size(), translated, machine, manual, missing, outdated, manualOutdated);
    }

    // ------------------------------------------------------------------ Reading

    /**
     * The English page in another language: every text whose translation belongs to exactly this English text
     * (or that a person wrote) is put in, the rest stays English. English itself comes back as it is.
     */
    @Transactional(readOnly = true)
    public HelpTexts.Assembled forReader(String slug, String title, String html, String language) {
        List<HelpTexts.Text> texts = HelpTexts.texts(title, html);
        if (TranslationStatus.SOURCE_LANGUAGE.equals(language) || texts.isEmpty()) {
            return new HelpTexts.Assembled(title, html, texts.size(), texts.size());
        }
        Map<String, String> keyToLocation = new HashMap<>();
        Map<String, String> sourceOf = new HashMap<>();
        for (HelpTexts.Text t : texts) {
            String key = TextRegistry.helpKey(slug, t.location());
            keyToLocation.put(key, t.location());
            sourceOf.put(t.location(), t.source());
        }
        Map<String, String> usable = new HashMap<>();
        for (TranslationEntry e : translations.findByLanguageCodeAndTranslationKeyIn(language, keyToLocation.keySet())) {
            String location = keyToLocation.get(e.getTranslationKey());
            boolean current = TranslationStatus.hash(sourceOf.get(location)).equals(e.getSourceHash());
            // A machine translation of an older English text says something else - English is the safer read.
            if (current || TranslationStatus.MANUAL.equals(e.getStatus())) usable.put(location, e.getTranslationValue());
        }
        return HelpTexts.assemble(title, html, usable);
    }

    private static Map<String, TranslationEntry> byKey(List<TranslationEntry> list) {
        Map<String, TranslationEntry> map = new HashMap<>();
        for (TranslationEntry e : list) map.put(e.getTranslationKey(), e);
        return map;
    }
}
