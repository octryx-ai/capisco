package ai.octryx.capisco.privacy;

import org.springframework.data.jpa.repository.JpaRepository;

public interface PiiUserPreferenceRepository extends JpaRepository<PiiUserPreference, String> {
}
