package ai.octryx.capisco.appbuilder.provider;

import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/page-providers")
@PreAuthorize("hasAnyRole('USER','ADMIN')")
public class PageProviderController {

    private final PageProviderService service;

    public PageProviderController(PageProviderService service) {
        this.service = service;
    }

    @GetMapping
    public List<PageProviderContract.Descriptor> catalog() {
        return service.catalog();
    }

    @PostMapping("/{providerId}/query")
    public QueryResultDTO query(@PathVariable String providerId,
                                @RequestBody PageProviderContract.QueryRequest request) {
        return service.query(providerId, request);
    }

    @ExceptionHandler(PageProviderException.class)
    public ResponseEntity<Map<String, Object>> failed(PageProviderException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", e.key(), "message", e.getMessage()));
    }
}
