package ai.octryx.capisco.workflow.repository;

import ai.octryx.capisco.workflow.model.Workflow;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkflowRepository extends JpaRepository<Workflow, Long> {
    /** Names are unique per owner only, so a name can mean several workflows. */
    List<Workflow> findAllByName(String name);

    List<Workflow> findAllByNameIgnoreCase(String name);

    boolean existsByName(String name);

    boolean existsByNameAndIdNot(String name, Long id);

    List<Workflow> findByActiveTrue();
}