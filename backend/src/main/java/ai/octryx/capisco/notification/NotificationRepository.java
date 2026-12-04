package ai.octryx.capisco.notification;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Reading the inbox: every method filters on the principal and the visible tenants.
 * The variants without tenants are for an ADMIN; there is deliberately no tenants-only method.
 */
@Repository
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findByRecipientUsernameOrderByCreatedAtDesc(
            String recipientUsername, Limit limit);

    List<Notification> findByRecipientUsernameAndTenant_IdInOrderByCreatedAtDesc(
            String recipientUsername, Collection<Long> tenantIds, Limit limit);

    long countByRecipientUsernameAndReadAtIsNull(String recipientUsername);

    long countByRecipientUsernameAndReadAtIsNullAndTenant_IdIn(
            String recipientUsername, Collection<Long> tenantIds);

    Optional<Notification> findByIdAndRecipientUsername(Long id, String recipientUsername);

    Optional<Notification> findByIdAndRecipientUsernameAndTenant_IdIn(
            Long id, String recipientUsername, Collection<Long> tenantIds);

    /**
     * What a source has to say is no longer true (a resolved alert): its unread rows count as read, for everybody.
     * Not a read path - it returns nothing but the number of rows.
     */
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.transaction.annotation.Transactional
    @org.springframework.data.jpa.repository.Query("UPDATE Notification n SET n.readAt = :at"
            + " WHERE n.sourceType = :type AND n.sourceId = :id AND n.readAt IS NULL")
    int markSourceRead(@org.springframework.data.repository.query.Param("type") String sourceType,
                       @org.springframework.data.repository.query.Param("id") String sourceId,
                       @org.springframework.data.repository.query.Param("at") java.time.LocalDateTime at);
}
