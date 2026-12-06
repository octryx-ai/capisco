package ai.octryx.capisco.outbox;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OutboxRecipientRepository extends JpaRepository<OutboxRecipient, Long> {

    List<OutboxRecipient> findByMessageIdOrderByIdAsc(Long messageId);
}
