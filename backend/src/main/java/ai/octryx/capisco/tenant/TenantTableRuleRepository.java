package ai.octryx.capisco.tenant;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface TenantTableRuleRepository extends JpaRepository<TenantTableRule, Long> {

    List<TenantTableRule> findByDatasourceIdOrderByTableNameAsc(Long datasourceId);

    /**
     * The table name comes out of the statement text and may be written in any
     * case there ({@code ORDERS}, {@code orders}) - the rule has to match both,
     * or the protection hangs on the capitalisation a page author happened to
     * use.
     */
    @Query("select r from TenantTableRule r"
            + " where r.datasourceId = :datasourceId and lower(r.tableName) = lower(:tableName)")
    Optional<TenantTableRule> findByDatasourceAndTableName(@Param("datasourceId") Long datasourceId,
                                                           @Param("tableName") String tableName);

    void deleteByDatasourceId(Long datasourceId);
}
