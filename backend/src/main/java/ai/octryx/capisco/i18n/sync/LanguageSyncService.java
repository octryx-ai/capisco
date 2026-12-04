package ai.octryx.capisco.i18n.sync;

import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.translate.MachineTranslator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Brings one language up to date with the English source: every missing key and every machine translation whose English
 * text changed is translated (again). Manual translations are never touched.
 */
@Service
public class LanguageSyncService {

    private static final Logger log = LoggerFactory.getLogger(LanguageSyncService.class);
    private static final int CHUNK = 200;

    /** Progress of one synchronisation. */
    public record Job(String language, String state, int total, int done, int failed, Instant startedAt, Instant finishedAt,
                      String message) { }

    /** Counts of one language against the English source. */
    public record Stats(String language, int sourceKeys, int missing, int outdated, int machine, int manual, int manualOutdated) { }

    private final TranslationRepository translations;
    private final MachineTranslator translator;
    private final TransactionTemplate tx;
    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "language-sync");
        t.setDaemon(true);
        return t;
    });
    private final Map<String, Job> jobs = new ConcurrentHashMap<>();

    public LanguageSyncService(TranslationRepository translations, MachineTranslator translator, TransactionTemplate tx) {
        this.translations = translations;
        this.translator = translator;
        this.tx = tx;
    }

    public Job job(String language) {
        return jobs.get(language);
    }

    /** Starts the synchronisation of a language (or returns the one already running). */
    public synchronized Job start(String language) {
        if (TranslationStatus.SOURCE_LANGUAGE.equals(language)) {
            throw new IllegalArgumentException("English is the source language - nothing to translate");
        }
        return submit(language, List.of(language), null, false);
    }

    /**
     * Synchronises only the given keys (the texts of one help page) in the given languages - the same rules as a whole
     * language: missing keys and machine translations of a changed source; with {@code force} also machine translations
     * that are up to date. Manual translations are never touched.
     */
    public synchronized Job startKeys(String jobId, List<String> languages, Collection<String> keys, boolean force) {
        List<String> targets = languages.stream().filter(l -> !TranslationStatus.SOURCE_LANGUAGE.equals(l)).distinct().toList();
        if (targets.isEmpty()) throw new IllegalArgumentException("No language to translate into");
        return submit(jobId, targets, Set.copyOf(keys), force);
    }

    private Job submit(String jobId, List<String> languages, Set<String> keys, boolean force) {
        if (!translator.available()) {
            throw new IllegalStateException("i18n.translatorUnavailable");
        }
        Job running = jobs.get(jobId);
        if (running != null && ("queued".equals(running.state()) || "running".equals(running.state()))) return running;
        String label = String.join(",", languages);
        Job queued = new Job(label, "queued", 0, 0, 0, Instant.now(), null, "");
        jobs.put(jobId, queued);
        worker.submit(() -> run(jobId, languages, keys, force));
        return queued;
    }

    /** What a text is for the translator: help paragraphs (with their formatting markers) or interface texts. */
    static MachineTranslator.Kind kindOf(String key) {
        return key.startsWith(TextRegistry.HELP_KEY_PREFIX) ? MachineTranslator.Kind.HELP : MachineTranslator.Kind.UI;
    }

    public Stats stats(String language) {
        Map<String, TranslationEntry> source = byKey(TranslationStatus.SOURCE_LANGUAGE);
        if (TranslationStatus.SOURCE_LANGUAGE.equals(language)) {
            // English is the source: nothing is missing or outdated against itself (its rows carry no source hash).
            int manualSource = (int) source.values().stream().filter(e -> TranslationStatus.MANUAL.equals(e.getStatus())).count();
            return new Stats(language, source.size(), 0, 0, 0, manualSource, 0);
        }
        Map<String, TranslationEntry> target = byKey(language);
        int missing = 0, outdated = 0, machine = 0, manual = 0, manualOutdated = 0;
        for (var e : source.entrySet()) {
            TranslationEntry t = target.get(e.getKey());
            if (t == null) { missing++; continue; }
            boolean changed = !TranslationStatus.hash(e.getValue().getTranslationValue()).equals(t.getSourceHash());
            if (TranslationStatus.MANUAL.equals(t.getStatus())) { manual++; if (changed) manualOutdated++; }
            else { machine++; if (changed) outdated++; }
        }
        return new Stats(language, source.size(), missing, outdated, machine, manual, manualOutdated);
    }

    private void run(String jobId, List<String> languages, Set<String> keys, boolean force) {
        Instant started = Instant.now();
        String label = String.join(",", languages);
        try {
            Map<String, TranslationEntry> source = byKey(TranslationStatus.SOURCE_LANGUAGE);
            if (keys != null) source.keySet().retainAll(keys);
            // What to do per language: missing keys and machine translations of a changed source. Manual ones stay.
            Map<String, Map<String, TranslationEntry>> todoByLanguage = new LinkedHashMap<>();
            int total = 0;
            for (String language : languages) {
                Map<String, TranslationEntry> target = byKey(language);
                Map<String, TranslationEntry> todo = new LinkedHashMap<>();
                for (var e : source.entrySet()) {
                    TranslationEntry t = target.get(e.getKey());
                    String hash = TranslationStatus.hash(e.getValue().getTranslationValue());
                    if (t == null || !TranslationStatus.MANUAL.equals(t.getStatus()) && (force || !hash.equals(t.getSourceHash()))) {
                        todo.put(e.getKey(), e.getValue());
                    }
                }
                todoByLanguage.put(language, todo);
                total += todo.size();
            }
            int done = 0, failed = 0;
            jobs.put(jobId, new Job(label, "running", total, 0, 0, started, null, ""));
            for (var perLanguage : todoByLanguage.entrySet()) {
                String language = perLanguage.getKey();
                Map<String, TranslationEntry> todo = perLanguage.getValue();
                // Interface texts and help paragraphs get different instructions - one kind per call.
                Map<MachineTranslator.Kind, List<String>> byKind = new LinkedHashMap<>();
                for (String key : todo.keySet()) byKind.computeIfAbsent(kindOf(key), k -> new ArrayList<>()).add(key);
                for (var kind : byKind.entrySet()) {
                    List<String> keyList = kind.getValue();
                    for (int from = 0; from < keyList.size(); from += CHUNK) {
                        List<String> chunk = keyList.subList(from, Math.min(keyList.size(), from + CHUNK));
                        List<String> texts = chunk.stream().map(k -> todo.get(k).getTranslationValue()).toList();
                        List<String> out = translator.translate(texts, TranslationStatus.SOURCE_LANGUAGE, language, kind.getKey());
                        int ok = save(language, chunk, todo, out);
                        done += ok;
                        failed += chunk.size() - ok;
                        jobs.put(jobId, new Job(label, "running", total, done, failed, started, null, ""));
                    }
                }
            }
            jobs.put(jobId, new Job(label, "done", total, done, failed, started, Instant.now(),
                    failed == 0 ? "" : failed + " texts could not be translated (placeholders or answer did not fit) - run again"));
            log.info("Synchronisation {} ({}): {} translated, {} failed", jobId, label, done, failed);
        } catch (InterruptedException stop) {
            Thread.currentThread().interrupt();
            jobs.put(jobId, new Job(label, "failed", 0, 0, 0, started, Instant.now(), "interrupted"));
        } catch (Exception e) {
            log.warn("Synchronisation {} ({}) failed: {}", jobId, label, e.getMessage());
            jobs.put(jobId, new Job(label, "failed", 0, 0, 0, started, Instant.now(), String.valueOf(e.getMessage())));
        }
    }

    /** Writes one chunk; a manual edit made while the model was translating wins. */
    private int save(String language, List<String> keys, Map<String, TranslationEntry> source, List<String> out) {
        return tx.execute(status -> {
            Map<String, TranslationEntry> now = byKey(language);
            List<TranslationEntry> write = new ArrayList<>();
            for (int i = 0; i < keys.size(); i++) {
                String text = out.get(i);
                if (text == null) continue;
                TranslationEntry src = source.get(keys.get(i));
                TranslationEntry entry = now.get(keys.get(i));
                if (entry != null && TranslationStatus.MANUAL.equals(entry.getStatus())) continue;
                if (entry == null) entry = new TranslationEntry(language, keys.get(i), text, src.getNamespace());
                entry.setTranslationValue(text);
                entry.setStatus(TranslationStatus.MACHINE);
                entry.setSourceHash(TranslationStatus.hash(src.getTranslationValue()));
                entry.setUpdatedBy("machine:" + translator.model());
                write.add(entry);
            }
            translations.saveAll(write);
            return write.size();
        });
    }

    private Map<String, TranslationEntry> byKey(String language) {
        Map<String, TranslationEntry> map = new HashMap<>();
        for (TranslationEntry e : translations.findByLanguageCode(language)) map.put(e.getTranslationKey(), e);
        return map;
    }
}
