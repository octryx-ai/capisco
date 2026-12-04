package ai.octryx.capisco.reports.render;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;

public interface ReportRenderRepository extends JpaRepository<ReportRender, String> {

    /** Uses the ticket once: 1 = this call used it, 0 = used before, expired or unknown. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update ReportRender r set r.ticketUsedAt = :now, r.sessionExpiresAt = :sessionUntil "
            + "where r.id = :id and r.ticketUsedAt is null and r.finishedAt is null and r.ticketExpiresAt > :now")
    int useTicket(@Param("id") String id, @Param("now") Instant now, @Param("sessionUntil") Instant sessionUntil);
}
