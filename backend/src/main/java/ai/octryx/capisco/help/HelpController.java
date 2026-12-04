package ai.octryx.capisco.help;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/** The help as readers use it: the side panel, the search and the full-page view. */
@RestController
@RequestMapping("/api/help")
@PreAuthorize("isAuthenticated()")
public class HelpController {

    private final HelpService service;

    public HelpController(HelpService service) {
        this.service = service;
    }

    /** The page for where the user is; 204 when nothing fits. */
    @GetMapping("/resolve")
    public ResponseEntity<HelpApi.ResolvedPage> resolve(@RequestParam(required = false) Long pageId,
                                                        @RequestParam(required = false) Long menuItemId,
                                                        @RequestParam(required = false) Long applicationId,
                                                        @RequestParam(required = false) String lang,
                                                        @RequestHeader(value = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
        return service.resolve(pageId, menuItemId, applicationId, lang, acceptLanguage)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/pages")
    public List<HelpApi.SearchHit> search(@RequestParam(required = false) String q,
                                          @RequestParam(required = false) String lang,
                                          @RequestHeader(value = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
        return service.search(q, lang, acceptLanguage);
    }

    @GetMapping("/pages/{slugOrUuid}")
    public HelpApi.ResolvedPage page(@PathVariable String slugOrUuid,
                                     @RequestParam(required = false) String lang,
                                     @RequestHeader(value = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
        return service.bySlugOrUuid(slugOrUuid, lang, acceptLanguage);
    }

    /** An image of a help page, sent with nosniff (no type guessing) and private (no shared caches). */
    @GetMapping("/assets/{uuid}")
    public ResponseEntity<byte[]> asset(@PathVariable String uuid) {
        HelpAsset asset = service.asset(uuid);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(asset.getContentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePrivate())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .body(asset.getBytes());
    }

    @ExceptionHandler(HelpException.class)
    public ResponseEntity<Map<String, Object>> problem(HelpException e) {
        return ResponseEntity.status(e.getStatus()).contentType(MediaType.APPLICATION_JSON).body(e.body());
    }
}
