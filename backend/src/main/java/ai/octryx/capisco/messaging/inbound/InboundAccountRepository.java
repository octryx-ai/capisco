package ai.octryx.capisco.messaging.inbound;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface InboundAccountRepository extends JpaRepository<InboundAccount, Long> {

    List<InboundAccount> findAllByOrderByNameAsc();

    List<InboundAccount> findByEnabledTrue();

    List<InboundAccount> findByAdapterTypeOrderByIdAsc(String adapterType);

    /** Takes or renews the lease when it is free, expired or already ours. */
    @Modifying
    @Query("UPDATE InboundAccount a SET a.leaseOwner = :owner, a.leaseUntil = :until WHERE a.id = :id "
            + "AND a.enabled = true AND (a.leaseOwner IS NULL OR a.leaseOwner = :owner OR a.leaseUntil < :now)")
    int lease(@Param("id") long id, @Param("owner") String owner, @Param("until") Instant until,
              @Param("now") Instant now);

    @Modifying
    @Query("UPDATE InboundAccount a SET a.leaseOwner = NULL, a.leaseUntil = NULL WHERE a.id = :id "
            + "AND a.leaseOwner = :owner")
    int release(@Param("id") long id, @Param("owner") String owner);
}
