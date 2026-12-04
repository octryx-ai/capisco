package ai.octryx.capisco.banner;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Maintaining banners - every endpoint here needs ADMIN (the list also shows switched-off banners). */
@RestController
@RequestMapping("/api/admin/banners")
@PreAuthorize("isAuthenticated()")
public class BannerAdminController {

    private final BannerService service;

    public BannerAdminController(BannerService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<BannerApi.BannerView> list() {
        return service.list();
    }

    @GetMapping("/{uuid}")
    @PreAuthorize("hasRole('ADMIN')")
    public BannerApi.BannerView get(@PathVariable String uuid) {
        return service.get(uuid);
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BannerApi.BannerView> create(@RequestBody BannerApi.BannerRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    @PutMapping("/{uuid}")
    @PreAuthorize("hasRole('ADMIN')")
    public BannerApi.BannerView update(@PathVariable String uuid, @RequestBody BannerApi.BannerRequest request) {
        return service.update(uuid, request);
    }

    @DeleteMapping("/{uuid}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable String uuid) {
        service.delete(uuid);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{uuid}/reset-dismissals")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> resetDismissals(@PathVariable String uuid) {
        service.resetDismissals(uuid);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(BannerException.class)
    public ResponseEntity<Map<String, Object>> problem(BannerException e) {
        return ResponseEntity.status(e.getStatus()).body(e.body());
    }
}
