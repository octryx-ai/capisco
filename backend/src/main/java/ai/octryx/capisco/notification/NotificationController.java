package ai.octryx.capisco.notification;

import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import org.springframework.data.domain.Limit;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * The inbox behind the bell; every read filters on the principal AND the visible tenants.
 * Tenants come from the session ({@link TenantContextService}), never from a request header.
 */
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 50;

    private final NotificationRepository repository;
    private final TenantContextService tenants;

    public NotificationController(NotificationRepository repository, TenantContextService tenants) {
        this.repository = repository;
        this.tenants = tenants;
    }

    /** The newest notifications of the signed-in user. */
    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public List<NotificationDto> list(@RequestParam(required = false) Integer limit) {
        String username = tenants.getCurrentUsername();
        TenantScopeSnapshot scope = tenants.visibleTenantScope();
        if (username == null || addressesNobody(scope)) {
            return List.of();
        }
        Limit newest = Limit.of(clamp(limit));
        List<Notification> rows = scope.unrestricted()
                ? repository.findByRecipientUsernameOrderByCreatedAtDesc(username, newest)
                : repository.findByRecipientUsernameAndTenant_IdInOrderByCreatedAtDesc(
                        username, scope.tenantIds(), newest);
        return rows.stream().map(NotificationDto::of).toList();
    }

    /** How many of them are unread. This is what the header polls. */
    @GetMapping("/unread-count")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public Map<String, Object> unreadCount() {
        String username = tenants.getCurrentUsername();
        TenantScopeSnapshot scope = tenants.visibleTenantScope();
        long unread = 0;
        if (username != null && !addressesNobody(scope)) {
            unread = scope.unrestricted()
                    ? repository.countByRecipientUsernameAndReadAtIsNull(username)
                    : repository.countByRecipientUsernameAndReadAtIsNullAndTenant_IdIn(
                            username, scope.tenantIds());
        }
        return Map.of("unread", unread);
    }

    /** Mark one as read; a row that is not the caller's answers 404, not 403. */
    @PostMapping("/{id}/read")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<Void> markRead(@PathVariable Long id) {
        String username = tenants.getCurrentUsername();
        TenantScopeSnapshot scope = tenants.visibleTenantScope();
        if (username == null || addressesNobody(scope)) {
            return ResponseEntity.notFound().build();
        }
        var found = scope.unrestricted()
                ? repository.findByIdAndRecipientUsername(id, username)
                : repository.findByIdAndRecipientUsernameAndTenant_IdIn(id, username, scope.tenantIds());
        if (found.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        Notification notification = found.get();
        if (notification.getReadAt() == null) {
            notification.setReadAt(LocalDateTime.now());
            repository.save(notification);
        }
        return ResponseEntity.noContent().build();
    }

    /** A user without an assigned tenant sees an empty bell, not an error: they can never be a recipient. */
    private boolean addressesNobody(TenantScopeSnapshot scope) {
        return !scope.unrestricted() && scope.tenantIds().isEmpty();
    }

    private int clamp(Integer limit) {
        if (limit == null || limit < 1) {
            return DEFAULT_LIMIT;
        }
        return Math.min(limit, MAX_LIMIT);
    }
}
