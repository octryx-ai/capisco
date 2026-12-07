package ai.octryx.capisco.servicetarget;

import jakarta.persistence.*;

import java.time.Instant;

/** One step in a clock's life (started, paused, resumed, met, warned, breached, reopened), for the object's history. */
@Entity
@Table(name = "service_clock_event", indexes = @Index(name = "idx_service_clock_event_subject",
        columnList = "workspace_id, subject_type, subject_id, at"))
public class ServiceClockEvent {

    public enum Kind { STARTED, PAUSED, RESUMED, MET, WARNED, BREACHED, REOPENED, CHANGED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "clock_id", nullable = false) private Long clockId;
    @Column(name = "workspace_id", nullable = false) private Long workspaceId;
    @Column(name = "subject_type", nullable = false, length = 100) private String subjectType;
    @Column(name = "subject_id", nullable = false, length = 400) private String subjectId;
    @Column(name = "target_key", nullable = false, length = 100) private String targetKey;
    @Enumerated(EnumType.STRING) @Column(name = "kind", nullable = false, length = 20) private Kind kind;
    @Column(name = "at", nullable = false) private Instant at;
    @Column(name = "actor", length = 100) private String actor;
    @Column(name = "detail", length = 500) private String detail;

    protected ServiceClockEvent() {
    }

    public ServiceClockEvent(ServiceClock clock, Kind kind, Instant at, String actor, String detail) {
        this.clockId = clock.getId();
        this.workspaceId = clock.getWorkspaceId();
        this.subjectType = clock.getSubjectType();
        this.subjectId = clock.getSubjectId();
        this.targetKey = clock.getTargetKey();
        this.kind = kind;
        this.at = at;
        this.actor = actor;
        this.detail = detail;
    }

    public String getTargetKey() { return targetKey; }
    public Kind getKind() { return kind; }
    public Instant getAt() { return at; }
    public String getActor() { return actor; }
    public String getDetail() { return detail; }
    public String getSubjectType() { return subjectType; }
}
