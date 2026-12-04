package ai.octryx.capisco.i18n.sync;

import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.model.TranslationUsage;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.repository.TranslationUsageRepository;
import ai.octryx.capisco.i18n.translate.TextSegments;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * The translation list of the language management: every English source key with its translation in one language,
 * the status, whether the source changed since, and where the text is used. Editing a translation makes it manual
 * (a synchronisation never overwrites it); releasing it hands it back to the machine.
 */
@Service
public class TranslationEntryService {

    /** One line of the list. */
    public record Row(String key, String namespace, String source, String value, String status, boolean outdated,
                      List<String> usedIn, String updatedBy) { }

    public record Page(List<Row> rows, int total, int page, int size) { }

    private final TranslationRepository translations;
    private final TranslationUsageRepository usages;

    public TranslationEntryService(TranslationRepository translations, TranslationUsageRepository usages) {
        this.translations = translations;
        this.usages = usages;
    }

    /**
     * @param filter all, missing, outdated (machine, source changed), machine, manual, manualOutdated
     * @param query  searched in key, English text and translation
     */
    public Page list(String language, String filter, String query, int page, int size) {
        Map<String, TranslationEntry> source = byKey(TranslationStatus.SOURCE_LANGUAGE);
        Map<String, TranslationEntry> target = TranslationStatus.SOURCE_LANGUAGE.equals(language) ? source : byKey(language);
        String q = query == null ? "" : query.strip().toLowerCase(Locale.ROOT);
        List<Row> matching = new ArrayList<>();
        for (TranslationEntry src : source.values()) {
            TranslationEntry t = target.get(src.getTranslationKey());
            String status = t == null ? "missing" : t.getStatus() == null ? TranslationStatus.MACHINE : t.getStatus();
            boolean outdated = t != null && t != src
                    && !TranslationStatus.hash(src.getTranslationValue()).equals(t.getSourceHash());
            if (!matches(filter, status, outdated)) continue;
            if (!q.isEmpty() && !(src.getTranslationKey().toLowerCase(Locale.ROOT).contains(q)
                    || src.getTranslationValue().toLowerCase(Locale.ROOT).contains(q)
                    || t != null && t.getTranslationValue().toLowerCase(Locale.ROOT).contains(q))) continue;
            matching.add(new Row(src.getTranslationKey(), src.getNamespace(), src.getTranslationValue(),
                    t == null ? null : t.getTranslationValue(), status, outdated, List.of(), t == null ? null : t.getUpdatedBy()));
        }
        matching.sort(Comparator.comparing(Row::key));
        int from = Math.min(matching.size(), Math.max(0, page) * size);
        List<Row> slice = matching.subList(from, Math.min(matching.size(), from + size));
        // "used in" only for the visible page: one query, not one per row.
        Map<String, List<String>> used = usages.findByTranslationKeyIn(slice.stream().map(Row::key).toList()).stream()
                .collect(Collectors.groupingBy(TranslationUsage::getTranslationKey,
                        Collectors.mapping(u -> u.getOwnerName() == null ? u.getOwnerType() : u.getOwnerName(),
                                Collectors.collectingAndThen(Collectors.toCollection(java.util.TreeSet::new), ArrayList::new))));
        List<Row> rows = slice.stream().map(r -> new Row(r.key(), r.namespace(), r.source(), r.value(), r.status(), r.outdated(),
                used.getOrDefault(r.key(), List.of()), r.updatedBy())).toList();
        return new Page(rows, matching.size(), page, size);
    }

    private static boolean matches(String filter, String status, boolean outdated) {
        return switch (filter == null ? "all" : filter) {
            case "missing" -> "missing".equals(status);
            case "outdated" -> outdated && !TranslationStatus.MANUAL.equals(status);
            case "machine" -> TranslationStatus.MACHINE.equals(status);
            case "manual" -> TranslationStatus.MANUAL.equals(status);
            case "manualOutdated" -> outdated && TranslationStatus.MANUAL.equals(status);
            default -> true;
        };
    }

    /** A person writes a translation (or the English source): manual, never overwritten by a synchronisation. */
    @Transactional
    public Row update(String language, String key, String value, String user) {
        TranslationEntry src = translations.findByLanguageCodeAndTranslationKeyIn(TranslationStatus.SOURCE_LANGUAGE, List.of(key))
                .stream().findFirst().orElseThrow(() -> new IllegalArgumentException("Unknown key: " + key));
        boolean english = TranslationStatus.SOURCE_LANGUAGE.equals(language);
        if (key.startsWith(TextRegistry.HELP_KEY_PREFIX)) {
            // The English text of a help page is written in the help editor; a translation must keep the markers
            // where bold, links and code begin and end, or it could not be put back into the page.
            if (english) throw new IllegalArgumentException("i18n.helpSourceInEditor");
            if (!TextSegments.fits(src.getTranslationValue(), value)) throw new IllegalArgumentException("i18n.helpMarkers");
        }
        TranslationEntry entry = english ? src : translations.findByLanguageCodeAndTranslationKeyIn(language, List.of(key))
                .stream().findFirst().orElseGet(() -> new TranslationEntry(language, key, value, src.getNamespace()));
        entry.setTranslationValue(value);
        if (english) {
            // A person changed an English source text: a new release must not reset it. Its translations become
            // outdated by themselves (their source hash no longer matches).
            entry.setStatus(TranslationStatus.MANUAL);
        } else {
            entry.setStatus(TranslationStatus.MANUAL);
            entry.setSourceHash(TranslationStatus.hash(src.getTranslationValue()));
        }
        entry.setUpdatedBy(user);
        translations.save(entry);
        return new Row(key, entry.getNamespace(), src.getTranslationValue(), value, entry.getStatus(), false, List.of(), user);
    }

    /** Hands a manual translation back to the machine; the next synchronisation translates it if its source changed. */
    @Transactional
    public void release(String language, String key, String user) {
        translations.findByLanguageCodeAndTranslationKeyIn(language, List.of(key)).forEach(e -> {
            if (TranslationStatus.SOURCE_LANGUAGE.equals(language)) {
                e.setStatus(TranslationStatus.SOURCE);
            } else {
                e.setStatus(TranslationStatus.MACHINE);
            }
            e.setUpdatedBy(user);
            translations.save(e);
        });
    }

    private Map<String, TranslationEntry> byKey(String language) {
        Map<String, TranslationEntry> map = new HashMap<>();
        for (TranslationEntry e : translations.findByLanguageCode(language)) map.put(e.getTranslationKey(), e);
        return map;
    }
}
