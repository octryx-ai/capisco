package ai.octryx.capisco.messaging.inbound;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface InboundCursorRepository extends JpaRepository<InboundCursor, Long> {

    Optional<InboundCursor> findByAccountIdAndCursorKey(Long accountId, String cursorKey);

    void deleteByAccountId(Long accountId);
}
