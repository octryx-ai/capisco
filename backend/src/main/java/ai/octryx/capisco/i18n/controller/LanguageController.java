package ai.octryx.capisco.i18n.controller;

import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.service.LanguageService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Languages of the user interface. Reading needs a sign-in, like everything ("without a sign-in nothing is allowed");
 * the login form uses its built-in texts.
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/languages")
@CrossOrigin(origins = {"http://localhost:3000", "http://127.0.0.1:3000"})
public class LanguageController {

    private final LanguageService languageService;

    private final ai.octryx.capisco.i18n.sync.LanguageSyncService languageSync;

    @Autowired
    public LanguageController(LanguageService languageService,
                              ai.octryx.capisco.i18n.sync.LanguageSyncService languageSync) {
        this.languageSync = languageSync;
        this.languageService = languageService;
    }

    /**
     * Get all languages
     * @return list of all languages
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping
    public ResponseEntity<List<Language>> getAllLanguages() {
        List<Language> languages = languageService.getAllLanguages();
        return ResponseEntity.ok(languages);
    }

    /**
     * Get all active languages
     * @return list of active languages
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/active")
    public ResponseEntity<List<Language>> getActiveLanguages() {
        List<Language> languages = languageService.getActiveLanguages();
        return ResponseEntity.ok(languages);
    }

    /** Get a language by its ID */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/{id}")
    public ResponseEntity<Language> getLanguageById(@PathVariable Long id) {
        return languageService.getLanguageById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** Get a language by its code */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/code/{code}")
    public ResponseEntity<Language> getLanguageByCode(@PathVariable String code) {
        return languageService.getLanguageByCode(code)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Get the default language
     * @return the default language if set, 404 otherwise
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/default")
    public ResponseEntity<Language> getDefaultLanguage() {
        return languageService.getDefaultLanguage()
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** Create a new language */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    public ResponseEntity<?> createLanguage(@RequestBody Language language) {
        try {
            Language createdLanguage = languageService.createLanguage(language);
            // Registering a language translates it: the machine translator fills every key in the background.
            try {
                if (!"en".equals(createdLanguage.getLanguageCode())) languageSync.start(createdLanguage.getLanguageCode());
            } catch (IllegalStateException noTranslator) {
                // Without the translator the language starts empty; "synchronise" fills it once one is configured.
            }
            return ResponseEntity.status(HttpStatus.CREATED).body(createdLanguage);
        } catch (IllegalArgumentException e) {
            Map<String, String> response = new HashMap<>();
            response.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(response);
        }
    }

    /** Update an existing language */
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public ResponseEntity<?> updateLanguage(@PathVariable Long id, @RequestBody Language languageDetails) {
        try {
            Language updatedLanguage = languageService.updateLanguage(id, languageDetails);
            return ResponseEntity.ok(updatedLanguage);
        } catch (IllegalArgumentException e) {
            Map<String, String> response = new HashMap<>();
            response.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(response);
        }
    }

    /** Delete a language */
    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteLanguage(@PathVariable Long id) {
        try {
            languageService.deleteLanguage(id);
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException e) {
            Map<String, String> response = new HashMap<>();
            response.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(response);
        }
    }

    /**
     * Initialize default languages
     * @return success message
     */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/init")
    public ResponseEntity<Map<String, String>> initializeDefaultLanguages() {
        languageService.initializeDefaultLanguages();
        
        Map<String, String> response = new HashMap<>();
        response.put("status", "success");
        response.put("message", "Default languages initialized");
        
        return ResponseEntity.ok(response);
    }
}