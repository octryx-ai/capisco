package ai.octryx.capisco.banner;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Banners for every logged-in user: the ones to show, and closing one. */
@RestController
@RequestMapping("/api/banners")
@PreAuthorize("isAuthenticated()")
public class BannerController {

    private final BannerService service;

    public BannerController(BannerService service) {
        this.service = service;
    }

    @GetMapping("/active")
    public List<BannerApi.ActiveBanner> active(@RequestParam(required = false) String lang,
                                               @RequestParam(required = false) Long applicationId,
                                               @RequestHeader(value = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
        return service.activeBanners(lang, acceptLanguage, applicationId);
    }

    @PostMapping("/{uuid}/dismiss")
    public ResponseEntity<Void> dismiss(@PathVariable String uuid) {
        service.dismiss(uuid);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(BannerException.class)
    public ResponseEntity<Map<String, Object>> problem(BannerException e) {
        return ResponseEntity.status(e.getStatus()).body(e.body());
    }
}
