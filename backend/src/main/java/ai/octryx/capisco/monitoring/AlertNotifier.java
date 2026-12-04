package ai.octryx.capisco.monitoring;

import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.notification.*;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.*;

/**
 * Writes the bell entries of an alert through the notification system (one row per recipient from {@link
 * AlertRecipients}, in the recipient's tenant, category SYSTEM, severity from the alert's label). They are marked read
 * when the alert is resolved.
 */
@Component
public class AlertNotifier implements MonitoringAlertState.Notifier {

    static final String SOURCE = "MONITORING_ALERT";
    private static final Logger log = LoggerFactory.getLogger(AlertNotifier.class);

    private final UserRepository users;
    private final TenantRepository tenants;
    private final TenantContextService scopes;
    private final NotificationPublisher publisher;
    private final NotificationRepository notifications;
    private final AlertTexts texts;
    private final Set<String> tenantRoles;
    private final String adminLink;
    private final String tenantLink;

    public AlertNotifier(UserRepository users, TenantRepository tenants, TenantContextService scopes, NotificationPublisher publisher,
                         NotificationRepository notifications, TranslationRepository translations,
                         @Value("${app.monitoring.alerts.tenant-roles:}") String tenantRoles,
                         @Value("${app.monitoring.alerts.admin-link:/}") String adminLink,
                         @Value("${app.monitoring.alerts.tenant-link:/}") String tenantLink) {
        this.users = users;
        this.tenants = tenants;
        this.scopes = scopes;
        this.publisher = publisher;
        this.notifications = notifications;
        this.texts = new AlertTexts((lang, key) -> translations.findByLanguageCodeAndNamespaceAndTranslationKey(lang, "translation", key)
                .map(TranslationEntry::getTranslationValue).filter(v -> !v.isBlank()));
        this.tenantRoles = new LinkedHashSet<>();
        for (String r : tenantRoles.split(",")) if (!r.isBlank()) this.tenantRoles.add(r.trim());
        this.adminLink = NotificationLink.require(adminLink);
        this.tenantLink = NotificationLink.require(tenantLink);
    }

    AlertTexts texts() {
        return texts;
    }

    @Override
    public void fired(FiringAlert alert) {
        List<Tenant> register = tenants.findAll();
        var recipients = AlertRecipients.of(alert.tenantKey(), users.findAll(), register, scopes::scopeOf, tenantRoles);
        if (recipients.none()) {
            log.warn("Alert {} reaches nobody (no administrator, no tenant role holder)", alert.alertname());
            return;
        }
        String tenantName = tenantName(register, alert.tenantKey());
        var params = AlertTexts.params(alert.alertname(), alert.labels(), tenantName);
        String titleKey = AlertTexts.titleKey(alert.alertname());
        String textKey = AlertTexts.textKey(alert.alertname());
        String title = texts.text("en", titleKey, params, AlertTexts.defaultTitle(params));
        String text = texts.text("en", textKey, params, null);
        var localized = new NotificationPublisher.Localized(titleKey, textKey, params);
        NotificationSeverity severity = severity(alert.severity());
        if (!recipients.admins().isEmpty()) {
            publisher.publish(new NotificationRequest(NotificationCategory.SYSTEM, severity, cut(title), text, adminLink, SOURCE,
                    alert.fingerprint()), recipients.admins(), localized);
        }
        if (!recipients.tenantUsers().isEmpty()) {
            publisher.publish(new NotificationRequest(NotificationCategory.SYSTEM, severity, cut(title), text, tenantLink, SOURCE,
                    alert.fingerprint()), recipients.tenantUsers(), localized);
        }
        log.info("Alert {} notified: {} administrator(s), {} tenant user(s)", alert.alertname(), recipients.admins().size(),
                recipients.tenantUsers().size());
    }

    @Override
    public void resolved(MonitoringAlert alert) {
        int n = notifications.markSourceRead(SOURCE, alert.getFingerprint(), LocalDateTime.now());
        log.info("Alert {} resolved, {} unread notification(s) marked read", alert.getAlertname(), n);
    }

    static NotificationSeverity severity(String label) {
        if (label == null) return NotificationSeverity.INFO;
        return switch (label.toLowerCase(Locale.ROOT)) {
            case "critical", "error", "page" -> NotificationSeverity.CRITICAL;
            case "warning", "warn" -> NotificationSeverity.WARNING;
            default -> NotificationSeverity.INFO;
        };
    }

    static String tenantName(Collection<Tenant> register, String key) {
        if (key == null) return null;
        var matches = register.stream().filter(t -> t.getExternalKey() != null && key.equals(t.getExternalKey().trim())).toList();
        return matches.size() == 1 ? matches.getFirst().getName() : null;
    }

    private static String cut(String title) {
        return title != null && title.length() > 250 ? title.substring(0, 250) : title;
    }
}
