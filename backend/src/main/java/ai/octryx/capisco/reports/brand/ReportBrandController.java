package ai.octryx.capisco.reports.brand;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Report designs: maintenance (ADMIN) and reading for reports. */
@RestController
@RequestMapping("/api/reports")
public class ReportBrandController {

    private final ReportBrandService service;

    public ReportBrandController(ReportBrandService service) {
        this.service = service;
    }

    @GetMapping("/brands")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> list() {
        return service.list();
    }

    @GetMapping("/brands/fonts")
    @PreAuthorize("isAuthenticated()")
    public List<Map<String, String>> fonts() {
        return ReportBrandService.FONTS;
    }

    @GetMapping("/brands/effective")
    @PreAuthorize("isAuthenticated()")
    public Map<String, Object> effective(@RequestParam(required = false) Long tenantId) {
        return service.effective(tenantId);
    }

    @GetMapping("/brands/{uuid}")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> get(@PathVariable String uuid) {
        return service.get(uuid);
    }

    @PostMapping("/brands")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> create(@RequestBody ReportBrandService.Request request) {
        return service.create(request);
    }

    @PutMapping("/brands/{uuid}")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> update(@PathVariable String uuid, @RequestBody ReportBrandService.Request request) {
        return service.update(uuid, request);
    }

    @DeleteMapping("/brands/{uuid}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable String uuid) {
        service.delete(uuid);
        return ResponseEntity.noContent().build();
    }

    @PostMapping(value = "/brands/{uuid}/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> upload(@PathVariable String uuid, @RequestParam(defaultValue = "logo") String slot,
                                      @RequestParam("file") MultipartFile file) throws IOException {
        if (file.getSize() > BrandImages.MAX_PNG_BYTES) {
            throw new ReportBrandService.BrandException(org.springframework.http.HttpStatus.BAD_REQUEST,
                    "report.brand.logoInvalid", "A logo may be at most 1 MB", null);
        }
        return service.uploadLogo(uuid, slot, file.getBytes(), file.getContentType());
    }

    @DeleteMapping("/brands/{uuid}/logo")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> removeLogo(@PathVariable String uuid, @RequestParam(defaultValue = "logo") String slot) {
        return service.removeLogo(uuid, slot);
    }

    @GetMapping("/brand-assets/{uuid}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<byte[]> asset(@PathVariable String uuid) {
        ReportBrandAsset a = service.asset(uuid);
        var response = ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(a.getContentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePrivate())
                .header("X-Content-Type-Options", "nosniff")
                .eTag("\"" + a.getSha256() + "\"");
        if (a.getContentType().contains("svg")) {
            response.header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
        }
        return response.body(a.getBytes());
    }

    @ExceptionHandler(ReportBrandService.BrandException.class)
    public ResponseEntity<Map<String, Object>> problem(ReportBrandService.BrandException e) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", e.code());
        body.put("message", e.getMessage());
        body.putAll(e.extra());
        return ResponseEntity.status(e.status()).body(body);
    }

    @ExceptionHandler(ReportBrandService.BrandNotFound.class)
    public ResponseEntity<Map<String, Object>> notFound(ReportBrandService.BrandNotFound e) {
        return ResponseEntity.status(404).body(Map.of("error", "report.brand.notFound", "message", e.getMessage()));
    }
}
