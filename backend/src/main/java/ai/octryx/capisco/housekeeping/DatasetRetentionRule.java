package ai.octryx.capisco.housekeeping;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/**
 * An authored retention rule about a database the platform did not create: structured table, time column and period plus a validated condition.
 * Count and delete are built from the same fields, so the preview and the night cannot drift.
 */
@Entity
@Table(name = "housekeeping_dataset_rule")
public class DatasetRetentionRule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /**
     * Stable across installations, because these rules travel.
     *
     * <p>The database id does not survive an export; this is what lets the same
     * rule be recognised on the other side and updated rather than duplicated.
     */
    @Column(nullable = false, unique = true, length = 36)
    private String uuid;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 500)
    private String description;

    /**
     * Which database. Referenced by id here and by <b>name</b> in the staging,
     * so an export never carries a host, a user or a password.
     */
    @Column(name = "datasource_id", nullable = false)
    private Long dataSourceId;

    @Column(name = "table_name", nullable = false, length = 128)
    private String tableName;

    @Column(name = "time_column", nullable = false, length = 128)
    private String timeColumn;

    @Column(name = "keep_days", nullable = false)
    private int keepDays;

    /** The author's own condition, or null. Must also hold for a row to go. */
    @Column(length = 2000)
    private String condition;

    @Column(nullable = false)
    private boolean enabled = true;

    /** New rules start reporting only: they run against somebody else's database. */
    @Column(name = "dry_run", nullable = false)
    private boolean dryRun = true;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    protected DatasetRetentionRule() {
    }

    public DatasetRetentionRule(String uuid, String name, Long dataSourceId, String tableName,
                                String timeColumn, int keepDays) {
        this.uuid = uuid;
        this.name = name;
        this.dataSourceId = dataSourceId;
        this.tableName = tableName;
        this.timeColumn = timeColumn;
        this.keepDays = keepDays;
    }

    /** The rule's id in the housekeeping list. Prefixed so it cannot collide with a built-in. */
    public String ruleId() {
        return "dataset:" + uuid;
    }

    public Long getId() {
        return id;
    }

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        this.uuid = uuid;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public Long getDataSourceId() {
        return dataSourceId;
    }

    public void setDataSourceId(Long dataSourceId) {
        this.dataSourceId = dataSourceId;
    }

    public String getTableName() {
        return tableName;
    }

    public void setTableName(String tableName) {
        this.tableName = tableName;
    }

    public String getTimeColumn() {
        return timeColumn;
    }

    public void setTimeColumn(String timeColumn) {
        this.timeColumn = timeColumn;
    }

    public int getKeepDays() {
        return keepDays;
    }

    public void setKeepDays(int keepDays) {
        this.keepDays = keepDays;
    }

    public String getCondition() {
        return condition;
    }

    public void setCondition(String condition) {
        this.condition = condition;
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
