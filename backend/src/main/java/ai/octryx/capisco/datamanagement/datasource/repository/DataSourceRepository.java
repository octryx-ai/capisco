package ai.octryx.capisco.datamanagement.datasource.repository;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface DataSourceRepository extends JpaRepository<DataSource, Long> {
    
    boolean existsByName(String name);
    
    Optional<DataSource> findByName(String name);
    
    Optional<DataSource> findByNameAndIdNot(String name, Long id);

    Optional<DataSource> findFirstByExternalDatabaseName(String externalDatabaseName);
}
