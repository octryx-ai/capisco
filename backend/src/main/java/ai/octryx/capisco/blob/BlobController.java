package ai.octryx.capisco.blob;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Files of owner records. Upload, list and link need the owner's rights; the content itself is fetched with the short
 * token from a link, which is why {@code /download} needs no session.
 */
@RestController
@RequestMapping("/api/blobs")
public class BlobController {

    private final BlobService blobs;

    public BlobController(BlobService blobs) {
        this.blobs = blobs;
    }

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> upload(@RequestParam String ownerKind, @RequestParam String ownerRef,
                                                      @RequestParam("file") MultipartFile file,
                                                      @RequestParam(required = false) Long pageId,
                                                      Authentication auth) throws IOException {
        StoredBlob blob = blobs.store(ownerKind, ownerRef, file.getOriginalFilename(), file.getContentType(),
                file.getBytes(), pageId, auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(view(blob));
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public List<Map<String, Object>> list(@RequestParam String ownerKind, @RequestParam String ownerRef,
                                          @RequestParam(required = false) Long pageId) {
        return blobs.list(ownerKind, ownerRef, pageId).stream().map(BlobController::view).toList();
    }

    @PostMapping("/{blobUid}/link")
    @PreAuthorize("isAuthenticated()")
    public BlobService.Link link(@PathVariable String blobUid, @RequestParam(required = false) Long pageId,
                                 @RequestParam(defaultValue = "false") boolean inline, Authentication auth) {
        return blobs.link(blobUid, pageId, inline, auth.getName());
    }

    /** Public on purpose: the signed, short-lived token is the credential (see PublicEndpoints). */
    @GetMapping("/download")
    @PreAuthorize("permitAll()")
    public ResponseEntity<ByteArrayResource> download(@RequestParam String token) {
        BlobService.Download download = blobs.fetch(token);
        return BlobResponses.serve(download.blob(), download.content(), download.inline());
    }

    @DeleteMapping("/{blobUid}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> delete(@PathVariable String blobUid, @RequestParam(required = false) Long pageId,
                                       Authentication auth) {
        boolean admin = auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        blobs.delete(blobUid, pageId, auth.getName(), admin);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{blobUid}/scan-status")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> scanStatus(@PathVariable String blobUid, @RequestBody Map<String, String> body) {
        try {
            return view(blobs.setScanStatus(blobUid, ScanStatus.valueOf(String.valueOf(body.get("status")))));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "blob.scanStatus");
        }
    }

    static Map<String, Object> view(StoredBlob blob) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", blob.getBlobUid());
        out.put("filename", blob.getFilename());
        out.put("mediaType", blob.getMediaType());
        out.put("sizeBytes", blob.getSizeBytes());
        out.put("sha256", blob.getSha256());
        out.put("scanStatus", blob.getScanStatus().name());
        out.put("createdBy", blob.getCreatedBy());
        out.put("createdAt", String.valueOf(blob.getCreatedAt()));
        return out;
    }
}
