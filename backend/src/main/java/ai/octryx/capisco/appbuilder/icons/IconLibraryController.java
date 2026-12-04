package ai.octryx.capisco.appbuilder.icons;

import ai.octryx.capisco.audit.service.AuditTrailService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Uploaded icons: all read in one call as data URLs by any signed-in user. Writing is for administrators. */
@RestController
@RequestMapping("/api/appbuilder/icons")
public class IconLibraryController {

    private final IconAssetRepository repository;
    private final AuditTrailService audit;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public IconLibraryController(IconAssetRepository repository, AuditTrailService audit) {
        this(repository, audit, Clock.systemUTC());
    }

    IconLibraryController(IconAssetRepository repository, AuditTrailService audit, Clock clock) {
        this.repository = repository;
        this.audit = audit;
        this.clock = clock;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public List<Map<String, Object>> list() {
        return repository.findAllByOrderByIconKeyAsc().stream().map(IconLibraryController::view).toList();
    }

    @PutMapping(value = "/{key}", consumes = "multipart/form-data")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<?> save(@PathVariable("key") String rawKey,
                                  @RequestParam("file") MultipartFile file,
                                  @RequestParam(value = "label", required = false) String label,
                                  Authentication authentication) throws IOException {
        String key;
        String type;
        byte[] bytes;
        try {
            key = IconFiles.key(rawKey);
            IconFiles.Picture picture = IconFiles.check(file == null ? null : file.getBytes());
            type = picture.type();
            bytes = picture.bytes();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
        IconAsset icon = repository.findByIconKey(key).orElseGet(IconAsset::new);
        boolean replaced = icon.getId() != null;
        icon.setIconKey(key);
        icon.setLabel(label == null || label.isBlank() ? null : label.trim().substring(0, Math.min(255, label.trim().length())));
        icon.setContentType(type);
        icon.setBytes(bytes);
        icon.setSizeBytes(bytes.length);
        icon.setSha256(sha256(bytes));
        icon.setUpdatedAt(Instant.now(clock));
        icon.setUpdatedBy(authentication != null ? authentication.getName() : "system");
        IconAsset saved = repository.save(icon);
        if (audit != null) {
            audit.record(replaced ? "UPDATE" : "CREATE", "APPBUILDER_ICON", key, "Icon library: " + type + " (" + bytes.length + " bytes)");
        }
        return ResponseEntity.status(replaced ? HttpStatus.OK : HttpStatus.CREATED).body(view(saved));
    }

    @DeleteMapping("/{key}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<?> delete(@PathVariable("key") String rawKey) {
        String key;
        try {
            key = IconFiles.key(rawKey);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
        return repository.findByIconKey(key).<ResponseEntity<?>>map(icon -> {
            repository.delete(icon);
            if (audit != null) {
                audit.record("DELETE", "APPBUILDER_ICON", key, "Icon library: removed");
            }
            return ResponseEntity.noContent().build();
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    static Map<String, Object> view(IconAsset icon) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("key", icon.getIconKey());
        out.put("label", icon.getLabel() == null ? "" : icon.getLabel());
        out.put("contentType", icon.getContentType());
        out.put("sizeBytes", icon.getSizeBytes());
        out.put("updatedAt", String.valueOf(icon.getUpdatedAt()));
        out.put("updatedBy", icon.getUpdatedBy() == null ? "" : icon.getUpdatedBy());
        out.put("dataUrl", "data:" + icon.getContentType() + ";base64," + Base64.getEncoder().encodeToString(icon.getBytes()));
        return out;
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
