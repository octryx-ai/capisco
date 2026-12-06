package ai.octryx.capisco.workspace;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** One run of the ownership migration with its report; its presence means the migration is done. */
@Entity
@Table(name = "workspace_migration_runs")
public class OwnershipMigrationRun {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "ran_at", nullable = false) private LocalDateTime ranAt;
    /** The report as JSON (see OwnershipMigration). */
    @Column(name = "report", columnDefinition = "TEXT") private String report;

    public Long getId() { return id; }
    public LocalDateTime getRanAt() { return ranAt; }
    public String getReport() { return report; }
}
