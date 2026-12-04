package ai.octryx.capisco.workflow.notification;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Resolves the recipients of a workflow event by scope, always within the given tenant scope, never installation-wide.
 * The scope is passed in because the caller may be a timer thread without a session.
 */
@Service
public class NotificationRecipientResolver {

    private static final Logger logger = LoggerFactory.getLogger(NotificationRecipientResolver.class);

    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    public NotificationRecipientResolver(UserRepository userRepository, ObjectMapper objectMapper) {
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    public List<NotificationRecipient> resolve(WorkflowEvent event, TenantScopeSnapshot scope) {
        Map<String, NotificationRecipient> recipients = new LinkedHashMap<>();
        TenantScopeSnapshot effective = scope != null ? scope : TenantScopeSnapshot.nobody();
        try {
            switch (event.getScope()) {
                case USER, CUSTOM -> {
                    for (String target : readStringList(event.getTargetUsers())) {
                        addUserTarget(recipients, target, effective);
                    }
                }
                case ROLE -> {
                    List<String> roles = readStringList(event.getTargetRoles());
                    for (User user : usersInScope(effective)) {
                        if (!user.isActive() || user.getRoles() == null) {
                            continue;
                        }
                        boolean matches = user.getRoles().stream().anyMatch(roles::contains);
                        if (matches) {
                            recipients.putIfAbsent(user.getUsername(), asRecipient(user));
                        }
                    }
                }
                case TENANT -> {
                    for (User user : usersInScope(effective)) {
                        if (user.isActive()) {
                            recipients.putIfAbsent(user.getUsername(), asRecipient(user));
                        }
                    }
                }
            }
        } catch (Exception e) {
            logger.error("Failed to resolve recipients for event {}: {}", event.getEventId(), e.getMessage(), e);
        }
        return new ArrayList<>(recipients.values());
    }

    /** Users the run may address: all for an unrestricted scope, otherwise the subtree (empty means nobody). */
    private List<User> usersInScope(TenantScopeSnapshot scope) {
        if (scope.unrestricted()) {
            return userRepository.findAll();
        }
        if (scope.tenantIds().isEmpty()) {
            return List.of();
        }
        return userRepository.findByAssignedTenant_IdIn(scope.tenantIds());
    }

    /** A target may be a username, an email address or a phone number. */
    private void addUserTarget(Map<String, NotificationRecipient> recipients, String target,
                               TenantScopeSnapshot scope) {
        if (target == null || target.isBlank()) {
            return;
        }
        String trimmed = target.trim();
        if (trimmed.contains("@")) {
            // An email address: match a user if possible, otherwise use it as-is.
            userRepository.findByEmail(trimmed).ifPresentOrElse(
                    user -> addIfInScope(recipients, user, scope),
                    () -> recipients.putIfAbsent(trimmed, NotificationRecipient.ofEmail(trimmed)));
        } else if (trimmed.matches("^\\+?[0-9 ()/-]{6,}$")) {
            recipients.putIfAbsent(trimmed, NotificationRecipient.ofPhone(trimmed));
        } else {
            userRepository.findByUsername(trimmed).ifPresentOrElse(
                    user -> addIfInScope(recipients, user, scope),
                    () -> logger.warn("Notification target user not found: {}", trimmed));
        }
    }

    /** A named user outside the scope is dropped, not downgraded to their bare email address. */
    private void addIfInScope(Map<String, NotificationRecipient> recipients, User user,
                              TenantScopeSnapshot scope) {
        if (!scope.includes(user.getAssignedTenantId())) {
            logger.warn("Notification target '{}' is outside the tenants this run may address - skipped",
                    user.getUsername());
            return;
        }
        recipients.putIfAbsent(user.getUsername(), asRecipient(user));
    }

    private static NotificationRecipient asRecipient(User user) {
        return NotificationRecipient.ofUser(user.getUsername(), user.getEmail(), user.getAssignedTenantId());
    }

    private List<String> readStringList(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            // Also accept a plain comma-separated string
            return List.of(json.split(","));
        }
    }
}
