package ai.octryx.capisco.i18n.sync;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.model.TranslationUsage;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.repository.TranslationUsageRepository;
import ai.octryx.capisco.i18n.translate.MachineTranslator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/**
 * Texts register themselves - nobody types keys into a list. App Builder texts ({@link #registerPage}): every text of a
 * page is registered when the page is saved, under the key of its place ({@link #pageKey}: page, widget, setting), in
 * the language the author wrote it in.
 */
@Service
public class TextRegistry {

    private static final Logger log = LoggerFactory.getLogger(TextRegistry.class);
    private static final String NAMESPACE = "translation";
    /**
     * Help page texts: never part of the bundles a browser loads (a section for some roles only must not reach
     * everybody), read by the help on the server.
     */
    public static final String HELP_NAMESPACE = "help";
    public static final String HELP_KEY_PREFIX = "help.";
    private static final Pattern FIELD = Pattern.compile("[A-Za-z][A-Za-z0-9_]{0,79}");

    private final TranslationRepository translations;
    private final TranslationUsageRepository usages;
    private final MachineTranslator translator;
    private final TransactionTemplate tx;
    private final LayoutTexts layoutTexts;
    private final java.util.Set<String> seenFields = java.util.concurrent.ConcurrentHashMap.newKeySet();
    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "text-registry");
        t.setDaemon(true);
        return t;
    });

    public TextRegistry(TranslationRepository translations, TranslationUsageRepository usages, MachineTranslator translator,
                        TransactionTemplate tx, ObjectMapper mapper) {
        this.translations = translations;
        this.usages = usages;
        this.translator = translator;
        this.tx = tx;
        this.layoutTexts = new LayoutTexts(mapper);
    }

    /** "page.&lt;page&gt;.&lt;location&gt;": readable - which page, which widget, which setting. */
    public static String pageKey(String pageName, String location) {
        String key = "page." + slug(pageName) + "." + location;
        // translation_key holds 255 characters; a deeper location is cut (the frontend cuts the same way).
        return key.length() <= 240 ? key : key.substring(0, 240);
    }

    public static String fieldKey(String field) {
        return "field." + field;
    }

    /** A page name as a key part: lower case, umlauts spelled out, everything else "-". */
    static String slug(String name) {
        String s = (name == null || name.isBlank() ? "page" : name).toLowerCase(java.util.Locale.ROOT)
                .replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss");
        s = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .replaceAll("[^a-z0-9]+", "-").replaceAll("(^-+|-+$)", "");
        return s.isEmpty() ? "page" : s.length() > 60 ? s.substring(0, 60) : s;
    }

    /**
     * Registers the texts of a saved page; never fails the save. Every text gets the key of its place ({@link
     * #pageKey}); a changed text keeps its key (its translations then show as outdated), a renamed page takes its
     * translations along.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int registerPage(Long pageId, String pageName, String layoutJson, String authorLanguage) {
        Map<String, String> texts = new LinkedHashMap<>();
        for (LayoutTexts.Found f : layoutTexts.of(layoutJson)) {
            String location = f.location().length() > 300 ? f.location().substring(0, 300) : f.location();
            texts.putIfAbsent(location, f.text());
        }
        return registerTexts("page", pageId, pageName, texts, location -> pageKey(pageName, location), authorLanguage, false, NAMESPACE);
    }

    /** "help.&lt;slug&gt;.&lt;location&gt;": which help page, which text in it (title, or the id of a paragraph). */
    public static String helpKey(String slug, String location) {
        String key = HELP_KEY_PREFIX + slug + "." + location;
        return key.length() <= 240 ? key : key.substring(0, 240);
    }

    /**
     * Registers the English texts of a published help page (location -> text, see {@code HelpTexts}): the English
     * source of every text under {@link #helpKey}, in the namespace {@link #HELP_NAMESPACE}. The help editor is the
     * only place the English is written, so it replaces whatever stands there.
     */
    @Transactional
    public int registerHelp(Long pageId, String slug, Map<String, String> englishByLocation, Map<String, String> moves) {
        if (moves != null) moves.forEach(this::move);
        return registerTexts("help", pageId, slug, englishByLocation, location -> helpKey(slug, location),
                TranslationStatus.SOURCE_LANGUAGE, false, HELP_NAMESPACE);
    }

    /**
     * location -> text of one owner (page or list): every text under the key of its place. A changed text keeps its
     * key (the translations then show as outdated), a renamed owner takes its translations along, texts written in
     * another language than English get their English source from the machine translator.
     */
    private int registerTexts(String ownerType, Long ownerId, String ownerName, Map<String, String> byLocation,
                              java.util.function.Function<String, String> keyOf, String authorLanguage,
                              boolean keepManual, String namespace) {
        String lang = authorLanguage == null || authorLanguage.isBlank() ? TranslationStatus.SOURCE_LANGUAGE
                : authorLanguage.toLowerCase(java.util.Locale.ROOT).split("[-_]")[0];
        boolean english = TranslationStatus.SOURCE_LANGUAGE.equals(lang);
        String owner = String.valueOf(ownerId);

        // Where the texts of this owner stood until now: location -> key. A renamed page or list has new keys for
        // the same locations - the translations move along instead of starting from nothing.
        Map<String, String> before = new HashMap<>();
        for (TranslationUsage u : usages.findByOwnerTypeAndOwnerId(ownerType, owner)) before.put(u.getLocation(), u.getTranslationKey());
        usages.deleteByOwner(ownerType, owner);

        Map<String, String> texts = new LinkedHashMap<>();
        List<TranslationUsage> used = new ArrayList<>();
        for (var e : byLocation.entrySet()) {
            String key = keyOf.apply(e.getKey());
            if (texts.putIfAbsent(key, e.getValue()) != null) continue;
            String old = before.get(e.getKey());
            if (old != null && !old.equals(key)) move(old, key);
            used.add(new TranslationUsage(key, ownerType, owner, ownerName, e.getKey()));
        }
        usages.saveAll(used);

        Map<String, TranslationEntry> existing = byKey(lang, texts.keySet());
        List<TranslationEntry> write = new ArrayList<>();
        List<String> changed = new ArrayList<>();
        for (var e : texts.entrySet()) {
            TranslationEntry entry = existing.get(e.getKey());
            if (entry != null && entry.getTranslationValue().equals(e.getValue())) continue;
            // A module's stored text is only the starting point: what a person wrote in the language management wins.
            if (entry != null && keepManual && TranslationStatus.MANUAL.equals(entry.getStatus())) continue;
            if (entry == null) entry = new TranslationEntry(lang, e.getKey(), e.getValue(), namespace);
            // What the author typed is the text of that language: the English source, or a manual translation.
            entry.setTranslationValue(e.getValue());
            entry.setStatus(english ? TranslationStatus.SOURCE : TranslationStatus.MANUAL);
            entry.setUpdatedBy(keepManual || HELP_NAMESPACE.equals(namespace) ? ownerType : "app-builder");
            write.add(entry);
            changed.add(e.getKey());
        }
        translations.saveAll(write);
        if (!english && !changed.isEmpty()) {
            // Written in another language: the English source follows (or is renewed) in the background.
            worker.submit(() -> makeSources(lang, changed));
        }
        if (!changed.isEmpty()) log.info("{} {} ('{}'): {} texts new or changed ({})", ownerType, ownerId, ownerName, changed.size(), lang);
        return changed.size();
    }

    /** One text of a mapping list item: the code (sourceValue) and which text (display / text). */
    public record ListText(String code, String part, String text) { }

    /**
     * Registers the texts of a saved mapping list (display and text value of every entry), like a page: under the
     * key of its place, in the author's language; a changed text keeps its key. Never fails the save.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int registerList(Long listId, String listName, List<ListText> items, String authorLanguage) {
        // Same handling as a page: one pass that writes texts, usages and the English source.
        Map<String, String> texts = new LinkedHashMap<>();
        for (ListText item : items) {
            if (item.code() == null || item.text() == null) continue;
            String t = item.text().strip();
            if (t.isEmpty() || t.startsWith("t:") || !t.matches("(?s).*\\p{L}.*") || t.contains("{{") || t.contains("${")) continue;
            texts.putIfAbsent(LayoutTexts.safe(item.code()) + "." + item.part(), t);
        }
        return registerTexts("list", listId, listName, texts, k -> listKeyOf(listName, k), authorLanguage, false, NAMESPACE);
    }

    /**
     * English source texts a module stores itself (the label and description of a rule variable), under the keys the
     * module chose: written as source, translated by the synchronisation. Unlike a page save, an English text a person
     * edited in the language management is kept.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int registerSources(String ownerType, long ownerId, String ownerName, Map<String, String> englishByKey) {
        Map<String, String> texts = new LinkedHashMap<>();
        for (var e : englishByKey.entrySet()) {
            if (e.getKey() == null || e.getKey().isBlank() || e.getKey().length() > 240) continue;
            if (e.getValue() == null || e.getValue().isBlank()) continue;
            texts.put(e.getKey(), e.getValue().strip());
        }
        return registerTexts(ownerType, ownerId, ownerName, texts, key -> key, TranslationStatus.SOURCE_LANGUAGE, true, NAMESPACE);
    }

    /** "list.&lt;list&gt;.&lt;code&gt;.&lt;display|text&gt;": which list, which entry, which text. */
    public static String listKeyOf(String listName, String location) {
        String key = "list." + slug(listName) + "." + location;
        return key.length() <= 240 ? key : key.substring(0, 240);
    }

    /** All languages of a key move to a new key - unless the new key already has texts of its own. */
    private void move(String from, String to) {
        if (!translations.findByTranslationKey(to).isEmpty()) return;
        List<TranslationEntry> rows = translations.findByTranslationKey(from);
        rows.forEach(r -> r.setTranslationKey(to));
        translations.saveAll(rows);
    }

    /** Field names shown without a title; the English label is written in the background. */
    public void registerFields(List<String> fields) {
        if (fields == null || fields.isEmpty()) return;
        // Called for every query result: only names this process has not seen yet go further.
        List<String> names = fields.stream().filter(f -> f != null && FIELD.matcher(f).matches() && seenFields.add(f))
                .distinct().limit(500).toList();
        if (names.isEmpty()) return;
        worker.submit(() -> makeFieldLabels(names));
    }

    private void makeFieldLabels(List<String> names) {
        try {
            Map<String, String> missing = new LinkedHashMap<>();
            Set<String> have = byKey(TranslationStatus.SOURCE_LANGUAGE, names.stream().map(TextRegistry::fieldKey).toList()).keySet();
            for (String n : names) if (!have.contains(fieldKey(n))) missing.put(fieldKey(n), n);
            if (missing.isEmpty() || !translator.available()) return;
            List<String> labels = translator.translate(new ArrayList<>(missing.values()), "en", "en", MachineTranslator.Kind.FIELD_NAME);
            tx.executeWithoutResult(status -> {
                List<TranslationEntry> write = new ArrayList<>();
                List<String> keys = new ArrayList<>(missing.keySet());
                for (int i = 0; i < keys.size(); i++) {
                    if (labels.get(i) == null) continue;
                    TranslationEntry entry = new TranslationEntry(TranslationStatus.SOURCE_LANGUAGE, keys.get(i), labels.get(i), NAMESPACE);
                    entry.setStatus(TranslationStatus.SOURCE);
                    entry.setUpdatedBy("machine:" + translator.model());
                    write.add(entry);
                    if (!usages.existsByTranslationKeyAndOwnerType(keys.get(i), "field"))
                        usages.save(new TranslationUsage(keys.get(i), "field", missing.get(keys.get(i)), missing.get(keys.get(i)), "column"));
                }
                translations.saveAll(write);
            });
        } catch (Exception e) {
            log.warn("Field labels not written: {}", e.getMessage());
        }
    }

    /** English source texts for texts written in another language (only where none exists yet). */
    private void makeSources(String lang, List<String> keys) {
        try {
            if (!translator.available()) return;
            Map<String, TranslationEntry> english = byKey(TranslationStatus.SOURCE_LANGUAGE, keys);
            Map<String, TranslationEntry> written = byKey(lang, keys);
            // New or renewed: every changed text, except where a person wrote the English text by hand.
            List<String> todo = keys.stream().filter(k -> written.containsKey(k)
                    && !(english.containsKey(k) && TranslationStatus.MANUAL.equals(english.get(k).getStatus()))).toList();
            if (todo.isEmpty()) return;
            List<String> out = translator.translate(todo.stream().map(k -> written.get(k).getTranslationValue()).toList(),
                    lang, TranslationStatus.SOURCE_LANGUAGE, MachineTranslator.Kind.UI);
            tx.executeWithoutResult(status -> {
                List<TranslationEntry> write = new ArrayList<>();
                for (int i = 0; i < todo.size(); i++) {
                    if (out.get(i) == null) continue;
                    TranslationEntry en = english.containsKey(todo.get(i)) ? english.get(todo.get(i))
                            : new TranslationEntry(TranslationStatus.SOURCE_LANGUAGE, todo.get(i), out.get(i), NAMESPACE);
                    en.setTranslationValue(out.get(i));
                    en.setStatus(TranslationStatus.SOURCE);
                    en.setUpdatedBy("machine:" + translator.model());
                    write.add(en);
                    // The author's own text now has a source: it is a manual translation of it.
                    TranslationEntry own = written.get(todo.get(i));
                    own.setSourceHash(TranslationStatus.hash(out.get(i)));
                    write.add(own);
                }
                translations.saveAll(write);
            });
        } catch (Exception e) {
            log.warn("English sources not written for {} texts ({}): {}", keys.size(), lang, e.getMessage());
        }
    }

    private Map<String, TranslationEntry> byKey(String lang, java.util.Collection<String> keys) {
        Map<String, TranslationEntry> map = new HashMap<>();
        if (keys.isEmpty()) return map;
        for (TranslationEntry e : translations.findByLanguageCodeAndTranslationKeyIn(lang, keys)) map.put(e.getTranslationKey(), e);
        return map;
    }
}
