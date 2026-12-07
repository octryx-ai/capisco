package ai.octryx.capisco.messaging.records;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface ModuleRecordRepository extends JpaRepository<ModuleRecord, Long> {

    Optional<ModuleRecord> findByCollectionAndRecordKey(String collection, String recordKey);

    List<ModuleRecord> findByCollectionAndStateOrderByUpdatedAtAscIdAsc(String collection, String state, Pageable page);

    List<ModuleRecord> findByCollectionOrderByUpdatedAtAscIdAsc(String collection, Pageable page);

    List<ModuleRecord> findByCollectionOrderByUpdatedAtDescIdDesc(String collection, Pageable page);

    @Modifying
    @Query("update ModuleRecord r set r.state = :state, r.data = :data, r.version = r.version + 1, r.updatedAt = :now "
            + "where r.collection = :collection and r.recordKey = :key and r.version = :version")
    int replace(@Param("collection") String collection, @Param("key") String key, @Param("version") long version,
                @Param("state") String state, @Param("data") String data, @Param("now") Instant now);

    @Modifying
    @Query("delete from ModuleRecord r where r.collection = :collection and r.recordKey = :key")
    int deleteRecord(@Param("collection") String collection, @Param("key") String key);

    @Modifying
    @Query("delete from ModuleRecord r where r.collection = :collection and r.updatedAt < :before")
    int purge(@Param("collection") String collection, @Param("before") Instant before);
}
