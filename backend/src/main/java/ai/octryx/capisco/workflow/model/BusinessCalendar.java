package ai.octryx.capisco.workflow.model;

import io.hypersistence.utils.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import org.hibernate.annotations.Type;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Working days and public holidays, maintained as data so business deadlines count working days. */
@Entity
@Table(name = "business_calendar")
public class BusinessCalendar {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "name", nullable = false, unique = true, length = 100)
    private String name;

    @Column(name = "description", length = 500)
    private String description;

    /** Non-working weekdays as names, e.g. "SATURDAY,SUNDAY". */
    @Column(name = "weekend_days", length = 200)
    private String weekendDays = "SATURDAY,SUNDAY";

    /** Public holidays as ISO dates. */
    @Type(JsonType.class)
    @Column(name = "holidays", columnDefinition = "JSONB")
    private List<String> holidays;

    /** IANA time zone the hours are meant in, e.g. "Asia/Bangkok"; empty means UTC. */
    @Column(name = "time_zone", length = 60)
    private String timeZone;

    /**
     * Working hours per weekday as "MONDAY": ["08:00-12:00", "13:00-17:00"]; a day left out works all day. Empty
     * means whole working days, as before working hours existed.
     */
    @Type(JsonType.class)
    @Column(name = "working_hours", columnDefinition = "JSONB")
    private java.util.Map<String, List<String>> workingHours;

    @Column(name = "tenant_id", length = 100)
    private String tenantId;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "updated_by", length = 255)
    private String updatedBy;

    @PrePersist
    @PreUpdate
    void touch() {
        this.updatedAt = LocalDateTime.now();
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }
    }

    public boolean isWorkingDay(LocalDate day) {
        String weekday = day.getDayOfWeek().name();
        if (weekendDays != null) {
            for (String freeDay : weekendDays.split(",")) {
                if (weekday.equalsIgnoreCase(freeDay.trim())) return false;
            }
        }
        return holidays == null || !holidays.contains(day.toString());
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getWeekendDays() { return weekendDays; }
    public void setWeekendDays(String weekendDays) { this.weekendDays = weekendDays; }
    public List<String> getHolidays() { return holidays; }
    public void setHolidays(List<String> holidays) { this.holidays = holidays; }
    public String getTimeZone() { return timeZone; }
    public void setTimeZone(String timeZone) { this.timeZone = timeZone; }
    public java.util.Map<String, List<String>> getWorkingHours() { return workingHours; }
    public void setWorkingHours(java.util.Map<String, List<String>> workingHours) { this.workingHours = workingHours; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }

    /** Stable identifier across environments; the numeric id differs per environment. */
    @Column(name = "uuid", length = 36, unique = true)
    private String uuid;

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        this.uuid = uuid;
    }
}
