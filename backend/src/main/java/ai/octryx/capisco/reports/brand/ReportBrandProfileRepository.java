package ai.octryx.capisco.reports.brand;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;

public interface ReportBrandProfileRepository extends JpaRepository<ReportBrandProfile, Long> {
    Optional<ReportBrandProfile> findByUuid(String uuid);

    Optional<ReportBrandProfile> findFirstByTenantIdIsNullOrderByIdAsc();

    Optional<ReportBrandProfile> findByTenantId(Long tenantId);

    List<ReportBrandProfile> findAllByOrderByNameAsc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from ReportBrandProfile p where p.uuid = :uuid")
    Optional<ReportBrandProfile> lockByUuid(@Param("uuid") String uuid);
}
