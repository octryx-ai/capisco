package ai.octryx.capisco.i18n.controller;

import ai.octryx.capisco.i18n.model.GlossaryEntry;
import ai.octryx.capisco.i18n.repository.GlossaryRepository;
import ai.octryx.capisco.i18n.sync.LanguageSyncService;
import ai.octryx.capisco.i18n.sync.TextRegistry;
import ai.octryx.capisco.i18n.sync.TranslationEntryService;
import ai.octryx.capisco.i18n.translate.ContentTranslationService;
import ai.octryx.capisco.i18n.translate.MachineTranslator;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * The intelligent part of the language management: status and synchronisation per language, the translation list
 * with filters, manual edits, the glossary, the registration of texts and the translation of dynamic content.
 */
@RestController
@RequestMapping("/api/i18n")
public class I18nController {

    private static final Pattern LANGUAGE = Pattern.compile("[a-z]{2,3}(-[A-Za-z]{2,4})?");

    private final LanguageSyncService sync;
    private final TranslationEntryService entries;
    private final GlossaryRepository glossary;
    private final TextRegistry registry;
    private final ContentTranslationService content;
    private final MachineTranslator translator;

    public I18nController(LanguageSyncService sync, TranslationEntryService entries, GlossaryRepository glossary,
                          TextRegistry registry, ContentTranslationService content, MachineTranslator translator) {
        this.sync = sync;
        this.entries = entries;
        this.glossary = glossary;
        this.registry = registry;
        this.content = content;
        this.translator = translator;
    }

    @GetMapping("/translator")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public Map<String, Object> translator() {
        return Map.of("available", translator.available(), "model", translator.model());
    }

    @GetMapping("/languages/{code}/stats")
    @PreAuthorize("hasRole('ADMIN')")
    public LanguageSyncService.Stats stats(@PathVariable String code) {
        return sync.stats(language(code));
    }

    /** "Synchronise": translate missing and outdated machine translations of a language. */
    @PostMapping("/languages/{code}/sync")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> startSync(@PathVariable String code) {
        try {
            return ResponseEntity.accepted().body(sync.start(language(code)));
        } catch (IllegalStateException | IllegalArgumentException refused) {
            return ResponseEntity.badRequest().body(Map.of("error", refused.getMessage()));
        }
    }

    @GetMapping("/languages/{code}/sync")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> syncState(@PathVariable String code) {
        LanguageSyncService.Job job = sync.job(language(code));
        return job == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(job);
    }

    @GetMapping("/entries")
    @PreAuthorize("hasRole('ADMIN')")
    public TranslationEntryService.Page list(@RequestParam String language, @RequestParam(defaultValue = "all") String filter,
                                             @RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "50") int size) {
        return entries.list(language(language), filter, q, page, Math.max(1, Math.min(200, size)));
    }

    /** A person writes a translation: it becomes manual and is never overwritten by a synchronisation. */
    @PutMapping("/entries/{code}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable String code, @RequestParam String key, @RequestBody Map<String, String> body) {
        String value = body.get("value");
        if (value == null || value.isBlank() || value.length() > 4000) {
            return ResponseEntity.badRequest().body(Map.of("error", "A text of up to 4000 characters is required"));
        }
        try {
            return ResponseEntity.ok(entries.update(language(code), key, value, user()));
        } catch (IllegalArgumentException unknown) {
            return ResponseEntity.badRequest().body(Map.of("error", unknown.getMessage()));
        }
    }

    /** Hands a manual translation back to the machine. */
    @PostMapping("/entries/{code}/release")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> release(@PathVariable String code, @RequestParam String key) {
        entries.release(language(code), key, user());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/glossary")
    @PreAuthorize("hasRole('ADMIN')")
    public List<GlossaryEntry> glossary() {
        return glossary.findAllByOrderByTermAscLanguageCodeAsc();
    }

    @PostMapping("/glossary")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> saveGlossary(@RequestBody Map<String, String> body) {
        String term = trim(body.get("term")), lang = trim(body.get("languageCode")), text = trim(body.get("translation"));
        if (term.isEmpty() || text.isEmpty() || term.length() > 200 || text.length() > 200) {
            return ResponseEntity.badRequest().body(Map.of("error", "Term and translation are required (up to 200 characters)"));
        }
        GlossaryEntry entry = glossary.findAllByOrderByTermAscLanguageCodeAsc().stream()
                .filter(g -> g.getTerm().equalsIgnoreCase(term) && g.getLanguageCode().equals(language(lang))).findFirst()
                .orElseGet(() -> new GlossaryEntry(term, language(lang), text, null));
        entry.setTranslation(text);
        entry.setNote(trim(body.get("note")));
        return ResponseEntity.ok(glossary.save(entry));
    }

    @DeleteMapping("/glossary/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteGlossary(@PathVariable Long id) {
        glossary.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    /** Dynamic content (reports, notes) in the viewer's language; translated once, then cached. */
    @PostMapping("/content/translate")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> translate(@RequestBody Map<String, Object> body) {
        Object raw = body.get("texts");
        String lang = String.valueOf(body.getOrDefault("language", ""));
        if (!(raw instanceof List<?> list) || !LANGUAGE.matcher(lang).matches()) {
            return ResponseEntity.badRequest().body(Map.of("error", "texts (list) and language are required"));
        }
        try {
            List<String> texts = list.stream().map(o -> o == null ? null : String.valueOf(o)).toList();
            return ResponseEntity.ok(Map.of("translations", content.translate(texts, lang)));
        } catch (IllegalArgumentException tooMuch) {
            return ResponseEntity.badRequest().body(Map.of("error", tooMuch.getMessage()));
        } catch (InterruptedException stop) {
            Thread.currentThread().interrupt();
            return ResponseEntity.status(503).build();
        }
    }

    private static String language(String code) {
        String c = trim(code).toLowerCase();
        if (!LANGUAGE.matcher(c).matches()) throw new IllegalArgumentException("Not a language code: " + code);
        return c;
    }

    private static String trim(String s) {
        return s == null ? "" : s.strip();
    }

    private static String user() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? "system" : auth.getName();
    }
}
