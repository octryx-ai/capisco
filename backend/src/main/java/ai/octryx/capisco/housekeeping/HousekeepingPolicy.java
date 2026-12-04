package ai.octryx.capisco.housekeeping;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/**
 * What somebody decided to keep, for one rule; a row exists only once somebody changed something.
 * Without a row the rule runs on its default, so "reset to default" is a delete.
 */
@Entity
@Table(name = "housekeeping_policy")
public class HousekeepingPolicy {

    @Id
    @Column(name = "rule_id", length = 64)
    private String ruleId;

    /** Days or versions, depending on the rule. */
    @Column(name = "keep_amount", nullable = false)
    private int keepAmount;

    /** Off means this rule does not run at all, which is a different intention from keeping everything. */
    @Column(nullable = false)
    private boolean enabled = true;

    /** While true the rule only reports what it would remove, until somebody has confirmed the number. */
    @Column(name = "dry_run", nullable = false)
    private boolean dryRun = false;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    protected HousekeepingPolicy() {
    }

    public HousekeepingPolicy(String ruleId, int keepAmount, boolean enabled, boolean dryRun,
                              String updatedBy) {
        this.ruleId = ruleId;
        this.keepAmount = keepAmount;
        this.enabled = enabled;
        this.dryRun = dryRun;
        this.updatedBy = updatedBy;
        this.updatedAt = LocalDateTime.now();
    }

    public String getRuleId() {
        return ruleId;
    }

    public int getKeepAmount() {
        return keepAmount;
    }

    public void setKeepAmount(int keepAmount) {
        this.keepAmount = keepAmount;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public boolean isDryRun() {
        return dryRun;
    }

    public void setDryRun(boolean dryRun) {
        this.dryRun = dryRun;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public String getUpdatedBy() {
        return updatedBy;
    }

    public void setUpdatedBy(String updatedBy) {
        this.updatedBy = updatedBy;
    }
}
