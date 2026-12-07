package ai.octryx.capisco.ontology.fields;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * The stored value of one record field of one object. {@code textValue} holds every kind in its canonical form;
 * numbers and dates are also kept typed, so lists can sort and filter them.
 */
@Entity
@Table(name = "object_field_value", uniqueConstraints = @UniqueConstraint(name = "uk_object_field_value",
        columnNames = {"ontology_id", "type_key", "object_id", "field_key"}),
        indexes = @Index(name = "idx_object_field_lookup", columnList = "ontology_id, type_key, field_key, text_value"))
public class ObjectFieldValue {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "ontology_id", nullable = false)
    private Long ontologyId;

    @Column(name = "type_key", nullable = false, length = 100)
    private String typeKey;

    @Column(name = "object_id", nullable = false, length = 400)
    private String objectId;

    @Column(name = "field_key", nullable = false, length = 100)
    private String fieldKey;

    @Column(name = "text_value", length = 4000)
    private String textValue;

    @Column(name = "number_value", precision = 30, scale = 6)
    private BigDecimal numberValue;

    @Column(name = "date_value")
    private LocalDate dateValue;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    @Version
    @Column(name = "row_version")
    private long rowVersion;

    protected ObjectFieldValue() {
    }

    public ObjectFieldValue(Long ontologyId, String typeKey, String objectId, String fieldKey) {
        this.ontologyId = ontologyId;
        this.typeKey = typeKey;
        this.objectId = objectId;
        this.fieldKey = fieldKey;
    }

    public void set(FieldValues.Canonical value, String user, Instant at) {
        this.textValue = value.text();
        this.numberValue = value.number();
        this.dateValue = value.date();
        this.updatedBy = user;
        this.updatedAt = at;
    }

    public Long getId() { return id; }
    public Long getOntologyId() { return ontologyId; }
    public String getTypeKey() { return typeKey; }
    public String getObjectId() { return objectId; }
    public String getFieldKey() { return fieldKey; }
    public String getTextValue() { return textValue; }
    public BigDecimal getNumberValue() { return numberValue; }
    public LocalDate getDateValue() { return dateValue; }
    public Instant getUpdatedAt() { return updatedAt; }
    public String getUpdatedBy() { return updatedBy; }
}
