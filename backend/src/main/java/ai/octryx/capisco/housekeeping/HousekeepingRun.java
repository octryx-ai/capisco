package ai.octryx.capisco.housekeeping;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** What one rule did, one night; written even when nothing was removed so a silent cleaner is visible. */
@Entity
@Table(name = "housekeeping_run", indexes = {
        @Index(name = "ix_housekeeping_run_rule", columnList = "rule_id, ran_at")
})
public class HousekeepingRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "rule_id", length = 64, nullable = false)
    private String ruleId;

    @Column(name = "ran_at", nullable = false)
    private LocalDateTime ranAt;

    /** Which pod did it, so a cluster's log can be read. */
    @Column(name = "ran_on", length = 100)
    private String ranOn;

    @Column(name = "keep_amount", nullable = false)
    private int keepAmount;

    /** How many rows the rule identified as removable. */
    @Column(nullable = false)
    private long matched;

    /** How many it actually removed - zero for a dry run. */
    @Column(nullable = false)
    private long removed;

    /** True when the rule only reported. */
    @Column(name = "dry_run", nullable = false)
    private boolean dryRun;

    /** What went wrong, when something did. Null on a normal run. */
    @Column(length = 500)
    private String problem;

    protected HousekeepingRun() {
    }

    public HousekeepingRun(String ruleId, String ranOn, int keepAmount, long matched, long removed,
                           boolean dryRun, String problem) {
        this.ruleId = ruleId;
        this.ranOn = ranOn;
        this.keepAmount = keepAmount;
        this.matched = matched;
        this.removed = removed;
        this.dryRun = dryRun;
        this.problem = problem;
        this.ranAt = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public String getRuleId() {
        return ruleId;
    }

    public LocalDateTime getRanAt() {
        return ranAt;
    }

    public String getRanOn() {
        return ranOn;
    }

    public int getKeepAmount() {
        return keepAmount;
    }

    public long getMatched() {
        return matched;
    }

    public long getRemoved() {
        return removed;
    }

    public boolean isDryRun() {
        return dryRun;
    }

    public String getProblem() {
        return problem;
    }
}
