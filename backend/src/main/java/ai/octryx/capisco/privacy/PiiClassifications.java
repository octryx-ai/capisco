package ai.octryx.capisco.privacy;

import ai.octryx.capisco.audit.service.AuditTrailService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The per-field decisions: read for every masked answer, so they sit behind a short cache. A change
 * clears this pod's cache at once and reaches the others within {@link #TTL_MS}.
 */
@Service
public class PiiClassifications {

    static final long TTL_MS = 30_000;

    private record Entry(List<SqlLineage.Classified> rows, long at) {
    }

    private final PiiFieldClassificationRepository repository;
    private final AuditTrailService audit;
    private final Map<Long, Entry> cache = new ConcurrentHashMap<>();
    private volatile Map<String, MaskType> maskedNames;
    private volatile long maskedNamesAt;

    public PiiClassifications(PiiFieldClassificationRepository repository, AuditTrailService audit) {
        this.repository = repository;
        this.audit = audit;
    }

    /** The decisions on the columns of these data sources (masked and explicitly not personal). */
    public List<SqlLineage.Classified> of(Collection<Long> dataSourceIds) {
        List<SqlLineage.Classified> out = new ArrayList<>();
        long now = System.currentTimeMillis();
        for (Long id : dataSourceIds) {
            if (id == null) {
                continue;
            }
            Entry e = cache.get(id);
            if (e == null || now - e.at() > TTL_MS) {
                List<SqlLineage.Classified> rows = repository.findByDataSourceId(id).stream()
                        .map(c -> new SqlLineage.Classified(c.getTableName(), c.getColumnName(), c.effectiveType()))
                        .toList();
                e = new Entry(rows, now);
                cache.put(id, e);
            }
            out.addAll(e.rows());
        }
        return out;
    }

    /**
     * Every column name masked anywhere, with its type (FULL where two decisions differ) - for answers whose origin
     * is no longer known (workflow payloads, the assistant's tool results): there a value is masked by its key when
     * that key names a masked column somewhere.
     */
    public Map<String, MaskType> maskedNames() {
        Map<String, MaskType> names = maskedNames;
        if (names == null || System.currentTimeMillis() - maskedNamesAt > TTL_MS) {
            Map<String, MaskType> fresh = new TreeMap<>();
            for (PiiFieldClassification c : repository.findAll()) {
                if (c.isMasked()) {
                    fresh.merge(SqlLineage.normal(c.getColumnName()), c.effectiveType(),
                            (a, b) -> a == b ? a : MaskType.FULL);
                }
            }
            names = Map.copyOf(fresh);
            maskedNames = names;
            maskedNamesAt = System.currentTimeMillis();
        }
        return names;
    }

    // ------------------------------------------------------------------ administration

    @Transactional(readOnly = true)
    public List<PiiFieldClassification> list(Long dataSourceId) {
        return dataSourceId == null ? repository.findAll() : repository.findByDataSourceId(dataSourceId);
    }

    /** Records one decision (masked without type = fully, unmasked without type = not personal); audited either way. */
    @Transactional
    public PiiFieldClassification decide(Long dataSourceId, String table, String column, boolean masked,
                                         MaskType type, String note, String by) {
        if (dataSourceId == null || column == null || column.isBlank()) {
            throw new IllegalArgumentException("Data source and column are required");
        }
        String t = SqlLineage.normal(table);
        String c = SqlLineage.normal(column);
        if (t.isEmpty()) {
            throw new IllegalArgumentException("The table is required");
        }
        PiiFieldClassification row = repository.findByDataSourceIdAndTableNameAndColumnName(dataSourceId, t, c)
                .orElseGet(PiiFieldClassification::new);
        row.setDataSourceId(dataSourceId);
        row.setTableName(t);
        row.setColumnName(c);
        row.setMasked(masked);
        row.setMaskType(masked ? (type != null ? type : MaskType.FULL) : null);
        row.setNote(note == null ? null : note.length() > 500 ? note.substring(0, 500) : note);
        row.setDecidedBy(by);
        row.setDecidedAt(LocalDateTime.now());
        PiiFieldClassification saved = repository.save(row);
        forget(dataSourceId);
        audit.record("PII_FIELD_DECISION", "PII_FIELD", dataSourceId + ":" + t + "." + c,
                masked ? "masked as " + saved.getMaskType() : "not personal");
        return saved;
    }

    /** Takes a decision back (the column is then undecided again and proposed once more). */
    @Transactional
    public void undecide(Long id) {
        repository.findById(id).ifPresent(row -> {
            repository.delete(row);
            forget(row.getDataSourceId());
            audit.record("PII_FIELD_UNDECIDED", "PII_FIELD",
                    row.getDataSourceId() + ":" + row.getTableName() + "." + row.getColumnName(), "decision removed");
        });
    }

    public void forget(Long dataSourceId) {
        cache.remove(dataSourceId);
        maskedNames = null;
    }
}
