package ai.octryx.capisco.outbox;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface OutboxMessageRepository extends JpaRepository<OutboxMessage, Long> {

    Optional<OutboxMessage> findByChannelAndIdempotencyKey(String channel, String idempotencyKey);

    @Query("SELECT m.id FROM OutboxMessage m WHERE m.status = ai.octryx.capisco.outbox.OutboxStatus.PENDING "
            + "AND m.nextAttemptAt <= :now AND m.channel IN :channels ORDER BY m.nextAttemptAt, m.id")
    List<Long> dueIds(@Param("now") Instant now, @Param("channels") Collection<String> channels, Pageable page);

    @Query("SELECT m.id FROM OutboxMessage m WHERE m.status = ai.octryx.capisco.outbox.OutboxStatus.SENDING "
            + "AND m.leaseUntil < :now")
    List<Long> expiredLeaseIds(@Param("now") Instant now);

    /** Takes the lease only if the message is still pending, so two workers never send the same message. */
    @Modifying
    @Query("UPDATE OutboxMessage m SET m.status = ai.octryx.capisco.outbox.OutboxStatus.SENDING, "
            + "m.leaseOwner = :owner, m.leaseUntil = :until, m.attempts = m.attempts + 1, m.updatedAt = :now "
            + "WHERE m.id = :id AND m.status = ai.octryx.capisco.outbox.OutboxStatus.PENDING")
    int claim(@Param("id") long id, @Param("owner") String owner, @Param("until") Instant until,
              @Param("now") Instant now);

    List<OutboxMessage> findByStatusInOrderByIdDesc(Collection<OutboxStatus> statuses, Pageable page);

    List<OutboxMessage> findAllByOrderByIdDesc(Pageable page);
}
