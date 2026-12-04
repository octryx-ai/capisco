package ai.octryx.capisco.tenant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** The high-water mark of the tenant reference, and why it is a stored number rather than a query. */
@Entity
@Table(name = "tenant_reference_sequence")
public class TenantReferenceSequence {

    /** One row, always. The table is a counter, not a collection. */
    public static final long ROW = 1L;

    @Id
    private Long id;

    /**
     * The next reference to hand out.
     *
     * <p>Read and written under a write lock, so two administrators creating a
     * tenant in the same second cannot both be told the same number.
     */
    @Column(name = "next_value", nullable = false)
    private long nextValue;

    protected TenantReferenceSequence() {
    }

    public TenantReferenceSequence(long nextValue) {
        this.id = ROW;
        this.nextValue = nextValue;
    }

    /** Hands out the next reference and spends it. The two halves are one operation on purpose. */
    public long issue() {
        return nextValue++;
    }

    public long getNextValue() {
        return nextValue;
    }

    public void setNextValue(long nextValue) {
        this.nextValue = nextValue;
    }
}
