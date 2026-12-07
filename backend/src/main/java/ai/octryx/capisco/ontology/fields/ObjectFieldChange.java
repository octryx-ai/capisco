package ai.octryx.capisco.ontology.fields;

import jakarta.persistence.*;

import java.time.Instant;

/** One change of a record field: the value before and after, who made it and through which workflow. */
@Entity
@Table(name = "object_field_change", indexes = @Index(name = "idx_object_field_change_object",
        columnList = "ontology_id, type_key, object_id, changed_at"))
public class ObjectFieldChange {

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

    @Column(name = "old_value", length = 4000)
    private String oldValue;

    @Column(name = "new_value", length = 4000)
    private String newValue;

    @Column(name = "changed_by", length = 100)
    private String changedBy;

    @Column(name = "changed_at", nullable = false)
    private Instant changedAt;

    @Column(name = "source", length = 200)
    private String source;

    protected ObjectFieldChange() {
    }

    public ObjectFieldChange(ObjectFieldValue at, String oldValue, String newValue, String changedBy, Instant changedAt,
                             String source) {
        this.ontologyId = at.getOntologyId();
        this.typeKey = at.getTypeKey();
        this.objectId = at.getObjectId();
        this.fieldKey = at.getFieldKey();
        this.oldValue = oldValue;
        this.newValue = newValue;
        this.changedBy = changedBy;
        this.changedAt = changedAt;
        this.source = source;
    }

    public Long getId() { return id; }
    public String getTypeKey() { return typeKey; }
    public String getObjectId() { return objectId; }
    public String getFieldKey() { return fieldKey; }
    public String getOldValue() { return oldValue; }
    public String getNewValue() { return newValue; }
    public String getChangedBy() { return changedBy; }
    public Instant getChangedAt() { return changedAt; }
    public String getSource() { return source; }
}
