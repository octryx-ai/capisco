package ai.octryx.capisco.notification;

import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Writes one row per recipient; recipients arrive already resolved because delivery threads have no session.
 * Refuses a fan-out beyond {@link #MAX_RECIPIENTS} and a link that leaves the application.
 */
@Service
public class NotificationPublisher {

    private static final Logger logger = LoggerFactory.getLogger(NotificationPublisher.class);

    /** The most people one notification may reach; a hard number, since a notification in a loop fans out fast. */
    public static final int MAX_RECIPIENTS = 200;

    private final NotificationRepository repository;
    private final TenantRepository tenantRepository;

    public NotificationPublisher(NotificationRepository repository, TenantRepository tenantRepository) {
        this.repository = repository;
        this.tenantRepository = tenantRepository;
    }

    /**
     * Write one row per recipient, in its own transaction so the record of something that already happened survives
     * a later rollback of the run.
     *
     * @return how many rows were written
     * @throws IllegalArgumentException when the link leaves the application,
     *         when nobody is addressed, or when more than {@link #MAX_RECIPIENTS}
     *         are
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int publish(NotificationRequest request, List<NotificationTarget> targets) {
        return write(request, targets, null);
    }

    /**
     * A notification the platform itself writes (e.g. a monitoring alert): title and text are translation keys, shown
     * in the viewer's language; {@code request.title()/text()} carry the English wording as the fallback.
     */
    public record Localized(String titleKey, String textKey, Map<String, String> params) {
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int publish(NotificationRequest request, List<NotificationTarget> targets, Localized localized) {
        return write(request, targets, localized);
    }

    private int write(NotificationRequest request, List<NotificationTarget> targets, Localized localized) {
        String link = NotificationLink.require(request.link());
        if (request.title() == null || request.title().isBlank()) {
            throw new IllegalArgumentException("A notification without a title says nothing - it is required.");
        }

        // One row per PERSON: the same user may be reached twice, once by name
        // and once through a role.
        Map<String, Long> byRecipient = new LinkedHashMap<>();
        for (NotificationTarget target : targets) {
            if (target == null || target.username() == null || target.username().isBlank()) {
                continue;
            }
            if (target.tenantId() == null) {
                // Never silently: a recipient without an assignment is exactly
                // the case a default tenant would paper over.
                logger.warn("Notification recipient '{}' has no assigned tenant and is skipped",
                        target.username());
                continue;
            }
            byRecipient.putIfAbsent(target.username(), target.tenantId());
        }

        if (byRecipient.isEmpty()) {
            throw new IllegalArgumentException(
                    "A notification that reaches nobody is worse than none, because people rely on it."
                    + " No recipient could be resolved.");
        }
        if (byRecipient.size() > MAX_RECIPIENTS) {
            // Deliberately refused rather than truncated. Writing the first 200
            // rows would leave the rest silently un-notified, and silence is
            // the one failure this feature cannot afford.
            throw new IllegalArgumentException("A notification may reach at most " + MAX_RECIPIENTS
                    + " recipients, this one addresses " + byRecipient.size()
                    + ". Narrow the target of the step.");
        }

        Set<Long> tenantIds = new LinkedHashSet<>(byRecipient.values());
        Map<Long, Tenant> tenants = tenantRepository.findAllById(tenantIds).stream()
                .collect(Collectors.toMap(Tenant::getId, tenant -> tenant));

        List<Notification> rows = new ArrayList<>(byRecipient.size());
        for (Map.Entry<String, Long> recipient : byRecipient.entrySet()) {
            Tenant tenant = tenants.get(recipient.getValue());
            if (tenant == null) {
                logger.warn("Notification recipient '{}' points at tenant {}, which no longer exists - skipped",
                        recipient.getKey(), recipient.getValue());
                continue;
            }
            Notification row = new Notification(recipient.getKey(), tenant, request.category(),
                    request.severity(), request.title(), request.text(), link,
                    request.sourceType(), request.sourceId());
            if (localized != null) {
                row.setTitleKey(localized.titleKey());
                row.setTextKey(localized.textKey());
                row.setTextParams(paramsJson(localized.params()));
            }
            rows.add(row);
        }

        repository.saveAll(rows);
        logger.info("Notification '{}' written for {} recipient(s), source {} {}",
                request.title(), rows.size(), request.sourceType(), request.sourceId());
        return rows.size();
    }

    private static String paramsJson(Map<String, String> params) {
        if (params == null || params.isEmpty()) {
            return null;
        }
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(params);
        } catch (Exception e) {
            return null;
        }
    }
}
