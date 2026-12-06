package ai.octryx.capisco.ontology;

import jakarta.persistence.*;

/**
 * How detection checks name-pattern relations on one data source: whether it samples values at all and how many.
 * An operational choice of this installation, so it does not travel with staging.
 */
@Entity
@Table(name = "ontology_source_settings")
public class OntologySourceSetting {

    public static final int DEFAULT_SAMPLE_SIZE = 10_000;
    public static final int MAX_SAMPLE_SIZE = 100_000;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "datasource_id", nullable = false, unique = true)
    private Long dataSourceId;

    @Column(name = "overlap_check", nullable = false)
    private boolean overlapCheck = true;

    @Column(name = "sample_size", nullable = false)
    private int sampleSize = DEFAULT_SAMPLE_SIZE;

    public Long getId() { return id; }
    public Long getDataSourceId() { return dataSourceId; }
    public void setDataSourceId(Long dataSourceId) { this.dataSourceId = dataSourceId; }
    public boolean isOverlapCheck() { return overlapCheck; }
    public void setOverlapCheck(boolean overlapCheck) { this.overlapCheck = overlapCheck; }
    public int getSampleSize() { return sampleSize; }

    /** Clamped to 100 .. {@link #MAX_SAMPLE_SIZE}: a sample is bounded by design. */
    public void setSampleSize(int sampleSize) {
        this.sampleSize = Math.max(100, Math.min(MAX_SAMPLE_SIZE, sampleSize));
    }
}
