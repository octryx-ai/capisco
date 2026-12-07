package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.workflow.service.BusinessTime;
import jakarta.persistence.*;

import java.time.Instant;

/**
 * The clock of one target of one object. Working minutes are counted per running stretch, so a pause stops the time
 * and a resume moves the due time on by what is left; a breach and a warning happen once per cycle.
 */
@Entity
@Table(name = "service_clock", uniqueConstraints = @UniqueConstraint(name = "uk_service_clock",
        columnNames = {"workspace_id", "subject_type", "subject_id", "target_key"}),
        indexes = {@Index(name = "idx_service_clock_due", columnList = "state, breached, due_at"),
                @Index(name = "idx_service_clock_warn", columnList = "state, warned, warn_at")})
public class ServiceClock {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "workspace_id", nullable = false) private Long workspaceId;
    @Column(name = "subject_type", nullable = false, length = 100) private String subjectType;
    @Column(name = "subject_id", nullable = false, length = 400) private String subjectId;
    @Column(name = "target_key", nullable = false, length = 100) private String targetKey;
    @Column(name = "label", length = 200) private String label;
    @Column(name = "policy_id", nullable = false) private Long policyId;
    @Column(name = "policy_name", length = 200) private String policyName;
    @Column(name = "policy_version", nullable = false) private int policyVersion;
    @Column(name = "minutes", nullable = false) private long minutes;
    @Column(name = "warn_percent", nullable = false) private int warnPercent;
    @Enumerated(EnumType.STRING) @Column(name = "on_reopen", nullable = false, length = 20) private ReopenRule onReopen;
    @Column(name = "calendar", length = 100) private String calendar;
    @Enumerated(EnumType.STRING) @Column(name = "state", nullable = false, length = 20) private ClockState state;
    @Column(name = "cycle", nullable = false) private int cycle;
    @Column(name = "started_at") private Instant startedAt;
    @Column(name = "segment_start") private Instant segmentStart;
    @Column(name = "used_minutes", nullable = false) private long usedMinutes;
    @Column(name = "due_at") private Instant dueAt;
    @Column(name = "warn_at") private Instant warnAt;
    @Column(name = "warned", nullable = false) private boolean warned;
    @Column(name = "breached", nullable = false) private boolean breached;
    @Column(name = "breached_at") private Instant breachedAt;
    @Column(name = "met_at") private Instant metAt;
    @Column(name = "paused_reason", length = 200) private String pausedReason;
    @Version @Column(name = "row_version") private long rowVersion;

    protected ServiceClock() {
    }

    public ServiceClock(Long workspaceId, String subjectType, String subjectId, ServiceTargetPolicy policy,
                        PolicyDefinition definition, PolicyDefinition.Target target) {
        this.workspaceId = workspaceId;
        this.subjectType = subjectType;
        this.subjectId = subjectId;
        this.targetKey = target.key();
        this.label = target.label();
        this.policyId = policy.getId();
        this.policyName = policy.getName();
        this.policyVersion = policy.getVersion();
        this.minutes = target.minutes();
        this.warnPercent = target.warnPercent();
        this.onReopen = target.onReopen();
        this.calendar = definition.calendar();
        this.state = ClockState.MET;
    }

    /**
     * Moves a running or paused clock to another policy's target (a raised priority, say): the working minutes used so
     * far stay, the new time and calendar count from now. A met clock stays as it is; false when nothing changed.
     */
    boolean retarget(ServiceTargetPolicy policy, PolicyDefinition definition, PolicyDefinition.Target target, Instant now,
                     BusinessTime before, BusinessTime after) {
        if (state == ClockState.MET) return false;
        if (policyId.equals(policy.getId()) && policyVersion == policy.getVersion()) return false;
        if (state == ClockState.RUNNING) usedMinutes += before.minutesBetween(segmentStart, now);
        this.label = target.label();
        this.policyId = policy.getId();
        this.policyName = policy.getName();
        this.policyVersion = policy.getVersion();
        this.minutes = target.minutes();
        this.warnPercent = target.warnPercent();
        this.onReopen = target.onReopen();
        this.calendar = definition.calendar();
        if (state == ClockState.RUNNING) run(now, after);
        return true;
    }

    /** Starts a fresh cycle with the full time. */
    void start(Instant now, BusinessTime time) {
        cycle++;
        startedAt = now;
        usedMinutes = 0;
        warned = false;
        breached = false;
        breachedAt = null;
        metAt = null;
        run(now, time);
    }

    boolean pause(Instant now, BusinessTime time, String reason) {
        if (state != ClockState.RUNNING) return false;
        usedMinutes += time.minutesBetween(segmentStart, now);
        state = ClockState.PAUSED;
        pausedReason = reason;
        dueAt = null;
        warnAt = null;
        return true;
    }

    boolean resume(Instant now, BusinessTime time) {
        if (state != ClockState.PAUSED) return false;
        run(now, time);
        return true;
    }

    boolean meet(Instant now, BusinessTime time) {
        if (state == ClockState.MET) return false;
        if (state == ClockState.RUNNING) usedMinutes += time.minutesBetween(segmentStart, now);
        state = ClockState.MET;
        metAt = now;
        dueAt = null;
        warnAt = null;
        return true;
    }

    /** What reopening does by the target's rule; false when the clock stays as it is. */
    boolean reopen(Instant now, BusinessTime time) {
        if (state != ClockState.MET || onReopen == ReopenRule.KEEP) return false;
        if (onReopen == ReopenRule.RESTART) start(now, time);
        else {
            metAt = null;
            run(now, time);
        }
        return true;
    }

    /** Working minutes left: negative once overdue; while paused what was left at the pause. */
    long remaining(Instant now, BusinessTime time) {
        long used = usedMinutes + (state == ClockState.RUNNING ? time.minutesBetween(segmentStart, now) : 0);
        return minutes - used;
    }

    private void run(Instant now, BusinessTime time) {
        state = ClockState.RUNNING;
        segmentStart = now;
        pausedReason = null;
        dueAt = time.plus(now, Math.max(0, minutes - usedMinutes));
        long warnMinute = minutes * warnPercent / 100;
        warnAt = warned ? null : time.plus(now, Math.max(0, warnMinute - usedMinutes));
    }

    void markWarned() {
        warned = true;
        warnAt = null;
    }

    void markBreached(Instant now) {
        breached = true;
        breachedAt = now;
    }

    public Long getId() { return id; }
    public Long getWorkspaceId() { return workspaceId; }
    public String getSubjectType() { return subjectType; }
    public String getSubjectId() { return subjectId; }
    public String getTargetKey() { return targetKey; }
    public String getLabel() { return label; }
    public Long getPolicyId() { return policyId; }
    public String getPolicyName() { return policyName; }
    public int getPolicyVersion() { return policyVersion; }
    public long getMinutes() { return minutes; }
    public String getCalendar() { return calendar; }
    public ClockState getState() { return state; }
    public int getCycle() { return cycle; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getDueAt() { return dueAt; }
    public Instant getWarnAt() { return warnAt; }
    public boolean isWarned() { return warned; }
    public boolean isBreached() { return breached; }
    public Instant getBreachedAt() { return breachedAt; }
    public Instant getMetAt() { return metAt; }
    public String getPausedReason() { return pausedReason; }
    public long getUsedMinutes() { return usedMinutes; }
}
