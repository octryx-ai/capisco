package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.AppBuilderAttachment;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.appbuilder.repository.AppBuilderAttachmentRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * File attachments on a business object (same key pair as the notes). A file belongs to the page it was attached on
 * and is readable with VIEW there; a file without a page stays with its uploader and ADMIN.
 */
@RestController
@RequestMapping("/api/attachments")
public class AppBuilderAttachmentController {

    private final AppBuilderAttachmentRepository repository;

    /** Upper limit per file - the content is stored in the database. */
    @Value("${appbuilder.attachment.max-bytes:10485760}")
    private long maxBytes = 10 * 1024 * 1024;

    private final EntityRecordScope scope;
    private final AppBuilderPageAccessService pages;

    /** For tests that only need the file name rules: no tenant scope, so nothing is visible. */
    public AppBuilderAttachmentController(AppBuilderAttachmentRepository repository) {
        this(repository, null, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public AppBuilderAttachmentController(AppBuilderAttachmentRepository repository,
                                          ai.octryx.capisco.tenant.TenantContextService tenants,
                                          AppBuilderPageAccessService pages) {
        this.repository = repository;
        this.scope = new EntityRecordScope(tenants);
        this.pages = pages;
    }

    /** List without contents; with a page only that page's files, which needs VIEW on it. */
    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> list(@RequestParam("key") String key,
                                  @RequestParam("value") String value,
                                  @RequestParam(value = "pageId", required = false) Long pageId,
                                  Authentication authentication) {
        if (pageId != null && !canView(pageId)) return forbidden();
        List<Map<String, Object>> rows = repository
                .findByEntityKeyIgnoreCaseAndEntityValueAndDeletedFalseOrderByUploadedAtDesc(key, value)
                .stream()
                .filter(a -> java.util.Objects.equals(pageId, a.getPageId()))
                .filter(a -> readable(a, authentication))
                .map(a -> Map.<String, Object>of(
                        "id", a.getId(),
                        "filename", a.getFilename(),
                        "mediaType", a.getMediaType() == null ? "" : a.getMediaType(),
                        "sizeBytes", a.getSizeBytes(),
                        "uploadedBy", a.getUploadedBy() == null ? "" : a.getUploadedBy(),
                        "uploadedAt", String.valueOf(a.getUploadedAt())))
                .toList();
        return ResponseEntity.ok(rows);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> upload(@RequestParam("key") String key,
                                    @RequestParam("value") String value,
                                    @RequestParam("file") MultipartFile file,
                                    @RequestParam(value = "pageId", required = false) Long pageId,
                                    Authentication authentication) throws IOException {
        if (pageId != null && !canView(pageId)) return forbidden();
        if (key == null || key.isBlank() || value == null || value.isBlank() || file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "key, value and file are mandatory"));
        }
        if (file.getSize() > maxBytes) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "The file is larger than allowed (" + (maxBytes / 1024 / 1024) + " MB)"));
        }

        AppBuilderAttachment attachment = new AppBuilderAttachment();
        attachment.setEntityKey(key.trim());
        attachment.setEntityValue(value.trim());
        attachment.setFilename(sanitizeFilename(file.getOriginalFilename()));
        attachment.setMediaType(file.getContentType());
        attachment.setSizeBytes(file.getSize());
        attachment.setContent(file.getBytes());
        attachment.setUploadedBy(authentication != null ? authentication.getName() : "system");
        attachment.setTenantId(scope.ownTenant());
        attachment.setPageId(pageId);
        attachment.setUploadedAt(LocalDateTime.now());
        AppBuilderAttachment saved = repository.save(attachment);

        return ResponseEntity.status(201).body(Map.of(
                "id", saved.getId(), "filename", saved.getFilename(), "sizeBytes", saved.getSizeBytes()));
    }

    @GetMapping("/{id}/content")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> download(@PathVariable Long id, Authentication authentication) {
        return repository.findById(id)
                .filter(a -> !a.isDeleted())
                .filter(a -> readable(a, authentication))
                .<ResponseEntity<?>>map(a -> ResponseEntity.ok()
                        .contentType(servedMediaType(a.getMediaType()))
                        // attachment: the file is downloaded, not run in the browser
                        .header(HttpHeaders.CONTENT_DISPOSITION,
                                "attachment; filename=\"" + a.getFilename() + "\"")
                        .body(new ByteArrayResource(a.getContent())))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /** The stored media type, or application/octet-stream when none or an unparsable one is stored. */
    public static MediaType servedMediaType(String stored) {
        if (stored == null || stored.isBlank()) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        try {
            return MediaType.parseMediaType(stored);
        } catch (InvalidMediaTypeException e) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id, Authentication authentication) {
        return repository.findById(id).filter(a -> readable(a, authentication)).map(attachment -> {
            if (!isAdmin(authentication) && !isUploader(attachment, authentication)) {
                return ResponseEntity.status(403).body(Map.of("error", "Only the uploader may delete"));
            }
            attachment.setDeleted(true);
            repository.save(attachment);
            return ResponseEntity.noContent().build();
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    /** Tenant scope always; then VIEW on the owning page, or for a file without a page its uploader or ADMIN. */
    private boolean readable(AppBuilderAttachment a, Authentication authentication) {
        if (!scope.allows(a.getTenantId())) return false;
        if (a.getPageId() != null) return canView(a.getPageId());
        return isAdmin(authentication) || isUploader(a, authentication);
    }

    private boolean canView(Long pageId) {
        return pages != null && pages.can(pageId, AppBuilderPagePermission.Permission.VIEW);
    }

    private static boolean isAdmin(Authentication authentication) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    private static boolean isUploader(AppBuilderAttachment a, Authentication authentication) {
        return authentication != null && authentication.getName().equals(a.getUploadedBy());
    }

    private static ResponseEntity<Map<String, String>> forbidden() {
        return ResponseEntity.status(403).body(Map.of("error", "No VIEW permission for this page"));
    }

    /**
     * The bare file name only, no path parts - otherwise a "../" in the name
     * could be used to manipulate the download header.
     */
    public String sanitizeFilename(String original) {
        if (original == null || original.isBlank()) return "file";
        String name = original.replace("\\", "/");
        name = name.substring(name.lastIndexOf('/') + 1);
        name = name.replaceAll("[\\r\\n\"]", "").trim();
        if (name.isBlank()) return "file";
        byte[] bytes = name.getBytes(StandardCharsets.UTF_8);
        return bytes.length > 255 ? name.substring(0, 100) : name;
    }
}
