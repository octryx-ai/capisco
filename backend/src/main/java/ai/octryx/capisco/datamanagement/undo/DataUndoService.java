package ai.octryx.capisco.datamanagement.undo;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * The rows as they were before an UPDATE or DELETE, and the script that puts them back. Rows are
 * kept because a reverse statement cannot be derived from a forward one.
 */
@Service
public class DataUndoService {
    private final DirectQueryService queries;
    private final AuditTrailService audit;
    private final TransactionTemplate writes;
    private final ObjectMapper mapper = new ObjectMapper();
    private volatile boolean ready;

    @PersistenceContext
    private EntityManager entityManager;

    /**
     * How many rows are worth keeping a copy of. Not a performance guess: a snapshot is only useful
     * if somebody can read the script it produces.
     */
    @Value("${app.undo.max-rows:5000}")
    private int maxRows;

    public DataUndoService(DirectQueryService queries, AuditTrailService audit,
                           PlatformTransactionManager transactions) {
        this.queries = queries;
        this.audit = audit;
        this.writes = new TransactionTemplate(transactions);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void createStore() {
        try {
            ensure();
        } catch (RuntimeException e) {
            org.slf4j.LoggerFactory.getLogger(DataUndoService.class)
                    .warn("The undo store could not be created: {}", e.getMessage());
        }
    }

    private void ensure() {
        if (ready) {
            return;
        }
        writes.executeWithoutResult(status -> entityManager.createNativeQuery("""
            CREATE TABLE IF NOT EXISTS data_undo (
                id            BIGSERIAL PRIMARY KEY,
                uuid          varchar(64) NOT NULL UNIQUE,
                datasource_id bigint      NOT NULL,
                dataset_id    bigint,
                table_name    text        NOT NULL,
                operation     varchar(16) NOT NULL,
                forward_sql   text        NOT NULL,
                rows_before   jsonb       NOT NULL,
                row_count     int         NOT NULL,
                undo_sql      text        NOT NULL,
                caveats       jsonb       NOT NULL,
                taken_by      text,
                taken_at      timestamp   NOT NULL DEFAULT now()
            )
            """).executeUpdate());
        ready = true;
    }

    /** What was captured, and what the script can and cannot do. */
    public record Snapshot(String uuid, int rowCount, String undoSql, List<String> caveats,
                           String reading, Long dataSourceId, Long datasetId, String table,
                           String operation, String forwardSql, String rowsJson, String actor) {
        public Map<String, Object> asMap() {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("undo", uuid);
            out.put("rowsCaptured", rowCount);
            out.put("undoSql", undoSql);
            out.put("caveats", caveats);
            out.put("message", reading);
            return out;
        }
    }

    /**
     * Reads the rows an UPDATE or DELETE is about to change, and builds the way back from them.
     * Called before the write and inside its transaction, so the rows read are exactly the rows
     * changed.
     */
    public Snapshot capture(DataSource source, Long datasetId, String table, String operation,
                            Map<String, Object> values, Map<String, Object> where,
                            String forwardSql, String actor, boolean allowWithoutUndo) {
        ensure();
        String op = operation.toUpperCase(Locale.ROOT);
        if (!op.equals("UPDATE") && !op.equals("DELETE")) {
            // An INSERT's reverse is a DELETE of what it wrote, and what it
            // wrote is not known until it has run. Handled by the caller after
            // the fact, not here.
            return null;
        }

        List<String> conditions = new ArrayList<>();
        List<Object> parameters = new ArrayList<>();
        for (Map.Entry<String, Object> entry : where.entrySet()) {
            conditions.add(entry.getKey() + " = ?");
            parameters.add(entry.getValue());
        }
        String selection = "SELECT * FROM " + table + " WHERE " + String.join(" AND ", conditions)
                + " LIMIT " + (maxRows + 1);

        List<Map<String, Object>> rows =
                queries.query(source, selection, parameters.toArray());

        if (rows.size() > maxRows) {
            if (!allowWithoutUndo) {
                throw new IllegalStateException("This " + op + " affects more than " + maxRows
                        + " rows, which is more than can usefully be kept as an undo script -"
                        + " " + maxRows + " INSERT statements is not something anybody executes"
                        + " by hand, and past that the way back is a restore from backup. The"
                        + " write has NOT been carried out. Narrow the condition, or ask for it"
                        + " again saying explicitly that you accept no undo.");
            }
            return new Snapshot(null, rows.size(), "", List.of("No undo was taken - too many"
                    + " rows, and this was carried out anyway on request."),
                    "Carried out without an undo script, as asked.",
                    source.getId(), datasetId, table, op, forwardSql, "[]", actor);
        }
        if (rows.isEmpty()) {
            return new Snapshot(null, 0, "", List.of(),
                    "Nothing matches that condition, so there is nothing to undo either.",
                    source.getId(), datasetId, table, op, forwardSql, "[]", actor);
        }

        List<String> caveats = new ArrayList<>();
        String undo = op.equals("DELETE")
                ? insertsFor(table, rows, caveats)
                : updatesFor(table, rows, where.keySet(), values.keySet(), caveats);

        /*
         * Held, not stored. The write happens against ANOTHER database, on its own connection, so
         * it is not in this transaction and can still fail - a foreign key, a check, a lock
         * timeout.
         */
        return new Snapshot(java.util.UUID.randomUUID().toString(), rows.size(), undo, caveats,
                rows.size() + " row" + (rows.size() == 1 ? "" : "s") + " read as they are. The"
                        + " script that puts them back is kept with this write once it has"
                        + " actually gone through"
                        + (caveats.isEmpty() ? "." : " - read the caveats before relying on it."),
                source.getId(), datasetId, table, op, forwardSql, json(rows), actor);
    }

    /** Keeps the snapshot, now that the write has really gone through. The second half of the split. */
    @Transactional
    public void confirm(Snapshot snapshot) {
        if (snapshot == null || snapshot.uuid() == null || snapshot.rowCount() == 0) {
            return;
        }
        ensure();
        entityManager.createNativeQuery("""
            INSERT INTO data_undo (uuid, datasource_id, dataset_id, table_name, operation,
                    forward_sql, rows_before, row_count, undo_sql, caveats, taken_by)
            VALUES (:uuid, :ds, :dataset, :table, :op, :forward, CAST(:rows AS jsonb), :count,
                    :undo, CAST(:caveats AS jsonb), :actor)
            """)
            .setParameter("uuid", snapshot.uuid()).setParameter("ds", snapshot.dataSourceId())
            .setParameter("dataset", snapshot.datasetId()).setParameter("table", snapshot.table())
            .setParameter("op", snapshot.operation())
            .setParameter("forward", snapshot.forwardSql())
            .setParameter("rows", snapshot.rowsJson()).setParameter("count", snapshot.rowCount())
            .setParameter("undo", snapshot.undoSql())
            .setParameter("caveats", json(snapshot.caveats()))
            .setParameter("actor", snapshot.actor()).executeUpdate();

        audit.record("UNDO_CAPTURED", "DATA_WRITE", snapshot.uuid(),
                snapshot.operation() + " on " + snapshot.table() + ": " + snapshot.rowCount()
                        + " row(s) kept before the change");
    }

    /** The rows a DELETE removed, as inserts. */
    private String insertsFor(String table, List<Map<String, Object>> rows,
                              List<String> caveats) {
        StringBuilder sql = new StringBuilder("-- Puts back " + rows.size()
                + " row(s) deleted from " + table + ".\n");
        for (Map<String, Object> row : rows) {
            List<String> columns = new ArrayList<>();
            List<String> literals = new ArrayList<>();
            row.forEach((column, value) -> {
                columns.add(column);
                literals.add(literal(value));
            });
            sql.append("INSERT INTO ").append(table).append(" (")
                    .append(String.join(", ", columns)).append(")\n  VALUES (")
                    .append(String.join(", ", literals)).append(");\n");
        }
        caveats.add("Re-inserting keeps the original ids, so anything that referenced these rows"
                + " points at them again. If rows in OTHER tables were removed along with these"
                + " - by a cascade, or by a second delete - those are not in this script.");
        caveats.add("A row that has been inserted again in the meantime with the same key will"
                + " make the corresponding statement fail. The script stops there rather than"
                + " skipping it, which is the safer of the two.");
        return sql.toString();
    }

    /** The values an UPDATE overwrote, as updates back. */
    private String updatesFor(String table, List<Map<String, Object>> rows,
                              java.util.Set<String> whereColumns,
                              java.util.Set<String> changedColumns, List<String> caveats) {
        StringBuilder sql = new StringBuilder("-- Puts back the previous values of "
                + rows.size() + " row(s) in " + table + ".\n");
        for (Map<String, Object> row : rows) {
            List<String> sets = new ArrayList<>();
            for (String column : changedColumns) {
                if (row.containsKey(column)) {
                    sets.add(column + " = " + literal(row.get(column)));
                }
            }
            List<String> conditions = new ArrayList<>();
            for (String column : whereColumns) {
                conditions.add(column + " = " + literal(row.get(column)));
            }
            if (sets.isEmpty() || conditions.isEmpty()) {
                continue;
            }
            sql.append("UPDATE ").append(table).append(" SET ")
                    .append(String.join(", ", sets)).append("\n  WHERE ")
                    .append(String.join(" AND ", conditions)).append(";\n");
        }
        /*
         * The honest weakness of an update-back, and it has to be said: the
         * condition identifies the row by the same columns the write used, and
         * if those are not a key, the script can hit rows the write never
         * touched.
         */
        caveats.add("Each statement finds its row by the same condition the write used ("
                + String.join(", ", whereColumns) + "). If that is not unique, the way back"
                + " reaches rows the change never touched - check that it identifies one row.");
        caveats.add("Only the columns the write changed are put back. Anything else that has"
                + " been edited since stays as it is now, which is usually what is wanted and"
                + " is worth knowing either way.");
        return sql.toString();
    }

    /** The undo scripts taken for a data source, newest first. */
    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> list(Long dataSourceId, int limit) {
        ensure();
        String where = dataSourceId == null ? "" : " WHERE datasource_id = :ds";
        var query = entityManager.createNativeQuery("""
            SELECT uuid, datasource_id, table_name, operation, row_count, taken_by, taken_at,
                   forward_sql, undo_sql, caveats::text
              FROM data_undo
            """ + where + " ORDER BY taken_at DESC LIMIT " + Math.min(Math.max(limit, 1), 200));
        if (dataSourceId != null) {
            query.setParameter("ds", dataSourceId);
        }
        List<Object[]> rows = query.getResultList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object[] row : rows) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("undo", row[0]);
            entry.put("dataSourceId", row[1]);
            entry.put("table", row[2]);
            entry.put("operation", row[3]);
            entry.put("rows", row[4]);
            entry.put("takenBy", row[5]);
            entry.put("takenAt", row[6]);
            entry.put("forwardSql", row[7]);
            entry.put("undoSql", row[8]);
            entry.put("caveats", readList(String.valueOf(row[9])));
            out.add(entry);
        }
        return out;
    }

    /**
     * A value as SQL literal, quoted by doubling; the result is a script for a person to review,
     * never run from here.
     */
    private static String literal(Object value) {
        if (value == null) {
            return "NULL";
        }
        if (value instanceof Number || value instanceof Boolean) {
            return String.valueOf(value);
        }
        return "'" + String.valueOf(value).replace("'", "''") + "'";
    }

    private String json(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (Exception e) {
            return "[]";
        }
    }

    private List<String> readList(String value) {
        try {
            return List.of(mapper.readValue(value, String[].class));
        } catch (Exception e) {
            return List.of();
        }
    }
}
