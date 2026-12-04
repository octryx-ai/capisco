package ai.octryx.capisco.privacy;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * The explicit decision on one source column - the only source of truth for masking; {@code masked = false} means "not personal".
 * Names are stored normalised ({@link SqlLineage#normal}); a table without schema matches it in any schema.
 */
@Entity
@Table(name = "pii_field_classification",
        uniqueConstraints = @UniqueConstraint(name = "uq_pii_field",
                columnNames = {"data_source_id", "table_name", "column_name"}))
public class PiiFieldClassification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "data_source_id", nullable = false)
    private Long dataSourceId;

    @Column(name = "table_name", nullable = false, length = 255)
    private String tableName;

    @Column(name = "column_name", nullable = false, length = 255)
    private String columnName;

    @Column(name = "masked", nullable = false)
    private boolean masked;

    @Enumerated(EnumType.STRING)
    @Column(name = "mask_type", length = 16)
    private MaskType maskType;

    @Column(name = "note", length = 500)
    private String note;

    @Column(name = "decided_by", length = 100)
    private String decidedBy;

    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getDataSourceId() { return dataSourceId; }
    public void setDataSourceId(Long dataSourceId) { this.dataSourceId = dataSourceId; }
    public String getTableName() { return tableName; }
    public void setTableName(String tableName) { this.tableName = tableName; }
    public String getColumnName() { return columnName; }
    public void setColumnName(String columnName) { this.columnName = columnName; }
    public boolean isMasked() { return masked; }
    public void setMasked(boolean masked) { this.masked = masked; }
    public MaskType getMaskType() { return maskType; }
    public void setMaskType(MaskType maskType) { this.maskType = maskType; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public String getDecidedBy() { return decidedBy; }
    public void setDecidedBy(String decidedBy) { this.decidedBy = decidedBy; }
    public LocalDateTime getDecidedAt() { return decidedAt; }
    public void setDecidedAt(LocalDateTime decidedAt) { this.decidedAt = decidedAt; }

    /** The type the lineage works with: null = not masked. A masked column without type is masked fully. */
    public MaskType effectiveType() {
        return masked ? (maskType != null ? maskType : MaskType.FULL) : null;
    }
}
