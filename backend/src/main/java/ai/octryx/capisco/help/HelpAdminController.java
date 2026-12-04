package ai.octryx.capisco.help;

import ai.octryx.capisco.i18n.sync.LanguageSyncService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Map;

/** Maintaining help pages - every endpoint here needs ADMIN (drafts are not for readers). */
@RestController
@RequestMapping("/api/admin/help")
@PreAuthorize("isAuthenticated()")
public class HelpAdminController {

    private final HelpAdminService service;

    public HelpAdminController(HelpAdminService service) {
        this.service = service;
    }

    @GetMapping("/pages")
    @PreAuthorize("hasRole('ADMIN')")
    public List<HelpApi.PageSummary> list() {
        return service.list();
    }

    @PostMapping("/pages")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<HelpApi.PageView> create(@RequestBody HelpApi.PageRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    @GetMapping("/pages/{uuid}")
    @PreAuthorize("hasRole('ADMIN')")
    public HelpApi.PageView get(@PathVariable String uuid) {
        return service.get(uuid);
    }

    /** Saves the draft of every language sent, the assignments, slug and "general help". */
    @PutMapping("/pages/{uuid}")
    @PreAuthorize("hasRole('ADMIN')")
    public HelpApi.PageView update(@PathVariable String uuid, @RequestBody HelpApi.PageRequest request) {
        return service.update(uuid, request);
    }

    @DeleteMapping("/pages/{uuid}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable String uuid) {
        service.delete(uuid);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/pages/{uuid}/publish")
    @PreAuthorize("hasRole('ADMIN')")
    public HelpApi.PageView publish(@PathVariable String uuid) {
        return service.publish(uuid);
    }

    @PostMapping(value = "/pages/{uuid}/assets", consumes = "multipart/form-data")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<HelpApi.UploadedAsset> upload(@PathVariable String uuid,
                                                        @RequestParam("file") MultipartFile file) throws IOException {
        if (file.getSize() > HelpAssets.MAX_BYTES) throw HelpException.invalid("Images may be at most 2 MB");
        return ResponseEntity.status(HttpStatus.CREATED).body(service.upload(uuid, file.getBytes(), file.getContentType()));
    }

    @GetMapping("/pages/{uuid}/translation-status")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, HelpApi.LanguageStatus> translationStatus(@PathVariable String uuid) {
        return service.translationStatus(uuid);
    }

    /**
     * Translates the published English texts of the page in the language management (the same synchronisation as the
     * language management's button, for this page's keys only): missing texts and machine translations of a changed
     * English text; force = renew every machine translation. Manual translations are never touched.
     */
    @PostMapping("/pages/{uuid}/translate")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<LanguageSyncService.Job> translate(@PathVariable String uuid,
                                                             @RequestBody(required = false) HelpApi.TranslateRequest request) {
        return ResponseEntity.accepted().body(service.translate(uuid, request));
    }

    @GetMapping("/pages/{uuid}/translate")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<LanguageSyncService.Job> translationJob(@PathVariable String uuid) {
        LanguageSyncService.Job job = service.translationJob(uuid);
        return job == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(job);
    }

    /** One language as readers would get it from the current English draft and the translations. */
    @GetMapping("/pages/{uuid}/preview")
    @PreAuthorize("hasRole('ADMIN')")
    public HelpApi.Preview preview(@PathVariable String uuid, @RequestParam String lang) {
        return service.preview(uuid, lang);
    }

    @GetMapping("/targets")
    @PreAuthorize("hasRole('ADMIN')")
    public HelpApi.Targets targets() {
        return service.targets();
    }

    @ExceptionHandler(HelpException.class)
    public ResponseEntity<Map<String, Object>> problem(HelpException e) {
        return ResponseEntity.status(e.getStatus()).body(e.body());
    }
}
