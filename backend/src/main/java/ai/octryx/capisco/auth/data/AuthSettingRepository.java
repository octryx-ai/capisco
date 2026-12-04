package ai.octryx.capisco.auth.data;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface AuthSettingRepository extends JpaRepository<AuthSetting, String> {
    // Basic CRUD operations provided by JpaRepository
}
