package ai.octryx.capisco.datamanagement.modelling;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * What a schema actually looks like right now, read from the catalog rather than from a migration
 * history.
 */
@Service
public class SchemaFingerprint {

    private final DirectQueryService queries;

    public SchemaFingerprint(DirectQueryService queries) {
        this.queries = queries;
    }

    /** Everything found in one schema, with a hash per object. */
    public record Snapshot(String dataSource, String schema, Instant takenAt,
                           List<SchemaObject> objects) {

        public Map<String, SchemaObject> byKey() {
            Map<String, SchemaObject> out = new LinkedHashMap<>();
            for (SchemaObject object : objects) {
                out.put(object.key(), object);
            }
            return out;
        }

        /** One hash over the whole schema, for "has anything moved since?". */
        public String fingerprint() {
            StringBuilder all = new StringBuilder();
            byKey().forEach((key, object) -> all.append(key).append('=')
                    .append(object.hash()).append('\n'));
            return SchemaObject.sha256(all.toString());
        }
    }

    public Snapshot read(DataSource source, String schema) {
        String target = schema == null || schema.isBlank() ? source.getSchema() : schema;
        if (target == null || target.isBlank()) {
            throw new IllegalArgumentException("This data source names no schema, so there is"
                    + " nothing to read. Give one - fingerprinting a whole server would answer a"
                    + " question nobody asked.");
        }
        List<SchemaObject> objects = new ArrayList<>();
        readTables(source, target, objects);
        readColumns(source, target, objects);
        readConstraints(source, target, objects);
        readIndexes(source, target, objects);
        SchemaRoutineReader.readFunctions(queries, source, target, objects);
        SchemaRoutineReader.readTriggers(queries, source, target, objects);
        SchemaRoutineReader.readSequences(queries, source, target, objects);
        SchemaRoutineReader.readTypes(queries, source, target, objects);
        return new Snapshot(source.getName(), target, Instant.now(), objects);
    }

    /**
     * Tables, including partitioned ones and their partitions. {@code relkind} tells the three
     * apart: {@code r} ordinary, {@code p} partitioned parent, and a partition is an ordinary table
     * with an entry in {@code pg_inherits}.
     */
    private void readTables(DataSource source, String schema, List<SchemaObject> out) {
        for (Map<String, Object> row : queries.query(source, """
                SELECT c.relname                                   AS name,
                       c.relkind                                   AS kind,
                       coalesce(pg_get_partkeydef(c.oid), '')      AS partition_key,
                       parent.relname                              AS parent,
                       coalesce(pg_get_expr(c.relpartbound, c.oid), '') AS bound,
                       CASE WHEN c.relkind = 'p' THEN
                                (SELECT coalesce(sum(leaf.reltuples), 0)::bigint
                                   FROM pg_partition_tree(c.oid) t
                                   JOIN pg_class leaf ON leaf.oid = t.relid
                                  WHERE leaf.relkind <> 'p' AND leaf.reltuples > 0)
                            ELSE greatest(c.reltuples, 0)::bigint END  AS approx_rows,
                       CASE WHEN c.relkind = 'p' THEN
                                (SELECT coalesce(sum(pg_total_relation_size(t.relid)), 0)::bigint
                                   FROM pg_partition_tree(c.oid) t)
                            ELSE pg_total_relation_size(c.oid) END     AS bytes
                  FROM pg_class c
                  JOIN pg_namespace n ON n.oid = c.relnamespace
                  LEFT JOIN pg_inherits i ON i.inhrelid = c.oid
                  LEFT JOIN pg_class parent ON parent.oid = i.inhparent
                 WHERE n.nspname = ? AND c.relkind IN ('r', 'p')
                 ORDER BY c.relname
                """, schema)) {
            String name = String.valueOf(row.get("name"));
            String parent = row.get("parent") == null ? null : String.valueOf(row.get("parent"));
            boolean partitioned = "p".equals(String.valueOf(row.get("kind")));
            String partitionKey = String.valueOf(row.getOrDefault("partition_key", ""));
            String bound = String.valueOf(row.getOrDefault("bound", ""));

            if (parent != null) {
                out.add(SchemaObject.of(SchemaObject.PARTITION, parent + "/" + name,
                        "PARTITION OF " + parent + " " + bound,
                        SchemaObject.facts("parent", parent, "approxRows", row.get("approx_rows"),
                                "bytes", row.get("bytes"))));
                continue;
            }
            out.add(SchemaObject.of(SchemaObject.TABLE, name,
                    partitioned ? "PARTITIONED BY " + partitionKey : "TABLE",
                    SchemaObject.facts("partitioned", partitioned,
                            "partitionKey", partitioned ? partitionKey : null,
                            "approxRows", row.get("approx_rows"), "bytes", row.get("bytes"))));
        }
    }

    /**
     * Columns, with the parts of a definition a change would alter, including identity and
     * generation.
     */
    private void readColumns(DataSource source, String schema, List<SchemaObject> out) {
        for (Map<String, Object> row : queries.query(source, """
                SELECT c.table_name, c.column_name, c.ordinal_position,
                       c.is_nullable, c.column_default, c.is_identity, c.is_generated,
                       format_type(a.atttypid, a.atttypmod) AS type
                  FROM information_schema.columns c
                  JOIN pg_class t   ON t.relname = c.table_name
                  JOIN pg_namespace n ON n.oid = t.relnamespace AND n.nspname = c.table_schema
                  JOIN pg_attribute a ON a.attrelid = t.oid AND a.attname = c.column_name
                 WHERE c.table_schema = ?
                 ORDER BY c.table_name, c.ordinal_position
                """, schema)) {
            String name = row.get("table_name") + "." + row.get("column_name");
            /*
             * The ordinal is not part of the definition, so column order differences are not
             * reported as drift.
             */
            String definition = row.get("type")
                    + ("YES".equals(String.valueOf(row.get("is_nullable"))) ? " NULL" : " NOT NULL")
                    + (row.get("column_default") == null ? ""
                            : " DEFAULT " + row.get("column_default"))
                    + ("YES".equals(String.valueOf(row.get("is_identity"))) ? " IDENTITY" : "")
                    + ("ALWAYS".equals(String.valueOf(row.get("is_generated")))
                            ? " GENERATED" : "");
            out.add(SchemaObject.of(SchemaObject.COLUMN, name, definition,
                    SchemaObject.facts("table", row.get("table_name"),
                            "position", row.get("ordinal_position"))));
        }
    }

    /** Primary keys, unique keys, foreign keys and checks, as Postgres words them. */
    private void readConstraints(DataSource source, String schema, List<SchemaObject> out) {
        for (Map<String, Object> row : queries.query(source, """
                SELECT rel.relname AS table_name, con.conname AS name, con.contype AS type,
                       pg_get_constraintdef(con.oid) AS definition, con.convalidated AS validated,
                       (con.conparentid <> 0) AS inherited
                  FROM pg_constraint con
                  JOIN pg_class rel ON rel.oid = con.conrelid
                  JOIN pg_namespace n ON n.oid = con.connamespace
                 WHERE n.nspname = ?
                 ORDER BY rel.relname, con.conname
                """, schema)) {
            out.add(SchemaObject.of(SchemaObject.CONSTRAINT,
                    row.get("table_name") + "." + row.get("name"),
                    String.valueOf(row.get("definition")),
                    SchemaObject.facts("table", row.get("table_name"), "type", row.get("type"),
                            // An unvalidated constraint is enforced for new rows and unproven for
                            // old ones, which is worth seeing.
                            "validated", row.get("validated"),
                            /*
                             * A partition's copy of its parent's key is reported but created and
                             * dropped by the parent.
                             */
                            "inherited", row.get("inherited"))));
        }
    }

    /** Indexes by their definition, which is how Postgres will show them back. */
    private void readIndexes(DataSource source, String schema, List<SchemaObject> out) {
        for (Map<String, Object> row : queries.query(source, """
                SELECT i.tablename, i.indexname, i.indexdef, c.relispartition AS on_partition,
                       idx.indisvalid AS valid,
                       EXISTS (SELECT 1 FROM pg_inherits h WHERE h.inhrelid = c.oid) AS inherited
                  FROM pg_indexes i
                  JOIN pg_class c ON c.relname = i.indexname
                  JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = i.schemaname
                  JOIN pg_index idx ON idx.indexrelid = c.oid
                 WHERE i.schemaname = ?
                 ORDER BY i.tablename, i.indexname
                """, schema)) {
            out.add(SchemaObject.of(SchemaObject.INDEX, String.valueOf(row.get("indexname")),
                    String.valueOf(row.get("indexdef")),
                    SchemaObject.facts("table", row.get("tablename"),
                            "onPartition", row.get("on_partition"),
                            /*
                             * An invalid index is what a failed CREATE INDEX CONCURRENTLY leaves
                             * behind, so it is reported.
                             */
                            "valid", row.get("valid"),
                            // Attached to a parent's partitioned index, so it is not created on its
                            // own.
                            "inherited", row.get("inherited"))));
        }
    }
}
