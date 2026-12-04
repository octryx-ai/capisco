package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.pagecheck.Finding;
import ai.octryx.capisco.appbuilder.pagecheck.PageCheck;
import ai.octryx.capisco.appbuilder.pagecheck.PageCheckService;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Page check stage 1 (static, layout only) for the working revision; executes nothing. Whoever may see the page may
 * check it.
 */
@RestController
@RequestMapping("/api/appbuilder/v2/pages")
public class StaticPageCheckController {

    private final AppBuilderPageRepository pageRepo;
    private final AppBuilderPageAccessService access;
    private final PageCheckService pageCheck;

    public StaticPageCheckController(AppBuilderPageRepository pageRepo,
                                     AppBuilderPageAccessService access,
                                     PageCheckService pageCheck) {
        this.pageRepo = pageRepo;
        this.access = access;
        this.pageCheck = pageCheck;
    }

    @GetMapping("/{id}/check")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> check(@PathVariable Long id) {
        if (pageRepo.findById(id).isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        access.require(id, Permission.VIEW);

        return pageCheck.checkDraft(id)
                .<ResponseEntity<?>>map(findings -> ResponseEntity.ok(report(id, findings)))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private static Map<String, Object> report(Long pageId, List<Finding> findings) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("pageId", pageId);
        // Which layout was checked - the builder's report says the same in its head.
        body.put("revision", "draft");
        body.put("errors", PageCheck.errors(findings));
        body.put("hints", PageCheck.hints(findings));
        body.put("findings", findings);
        return body;
    }
}
