package ai.octryx.capisco.monitoring;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** The state of one alert as Capisco has seen it, one row per fingerprint (name + labels), reopened when it fires again. */
@Entity
@Table(name = "monitoring_alert", uniqueConstraints = @UniqueConstraint(name = "uk_monitoring_alert_fingerprint", columnNames = "fingerprint"))
@Getter
@Setter
public class MonitoringAlert {

    /** Alerts the metrics store reports (ALERTS series). */
    public static final String ORIGIN_STORE = "STORE";
    /** What Capisco notices itself (the store cannot be read). */
    public static final String ORIGIN_CAPISCO = "CAPISCO";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "fingerprint", nullable = false, length = 64)
    private String fingerprint;

    @Column(name = "origin", nullable = false, length = 20)
    private String origin;

    @Column(name = "alertname", nullable = false, length = 120)
    private String alertname;

    @Column(name = "severity", length = 20)
    private String severity;

    /** The alert's tenant label (tenant data id); null = an alert of the platform, for platform administrators only. */
    @Column(name = "tenant_key", length = 64)
    private String tenantKey;

    /** The allowed labels of the alert, JSON object. */
    @Column(name = "labels_json", columnDefinition = "TEXT")
    private String labelsJson;

    @Column(name = "firing_since", nullable = false)
    private Instant firingSince;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    /** null = firing. */
    @Column(name = "resolved_at")
    private Instant resolvedAt;

    @Column(name = "notified_at")
    private Instant notifiedAt;
}
