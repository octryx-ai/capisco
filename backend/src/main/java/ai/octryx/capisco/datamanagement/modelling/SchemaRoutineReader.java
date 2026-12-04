package ai.octryx.capisco.datamanagement.modelling;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;

import java.util.List;
import java.util.Map;

/** Reads a schema's functions, triggers, own types and sequences into schema objects. */
final class SchemaRoutineReader {

    private SchemaRoutineReader() {
    }

    /** Functions and procedures, with their whole body - the case in point. */
    static void readFunctions(DirectQueryService queries, DataSource source, String schema,
                         List<SchemaObject> out) {
        for (Map<String, Object> row : queries.query(source, """
                SELECT p.proname AS name,
                       pg_get_function_identity_arguments(p.oid) AS args,
                       pg_get_functiondef(p.oid) AS definition
                  FROM pg_proc p
                  JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = ? AND p.prokind IN ('f', 'p')
                 ORDER BY p.proname
                """, schema)) {
            String args = String.valueOf(row.getOrDefault("args", ""));
            out.add(SchemaObject.of(SchemaObject.FUNCTION,
                    row.get("name") + "(" + args + ")",
                    String.valueOf(row.get("definition")),
                    SchemaObject.facts("arguments", args)));
        }
    }

    /** Triggers, and what they call. */
    static void readTriggers(DirectQueryService queries, DataSource source, String schema,
                         List<SchemaObject> out) {
        for (Map<String, Object> row : queries.query(source, """
                SELECT rel.relname AS table_name, t.tgname AS name,
                       pg_get_triggerdef(t.oid) AS definition
                  FROM pg_trigger t
                  JOIN pg_class rel ON rel.oid = t.tgrelid
                  JOIN pg_namespace n ON n.oid = rel.relnamespace
                 WHERE n.nspname = ? AND NOT t.tgisinternal
                 ORDER BY rel.relname, t.tgname
                """, schema)) {
            out.add(SchemaObject.of(SchemaObject.TRIGGER,
                    row.get("table_name") + "." + row.get("name"),
                    String.valueOf(row.get("definition")),
                    SchemaObject.facts("table", row.get("table_name"))));
        }
    }

    /** The domains, enums and composites the schema defines; columns can be declared with them. */
    static void readTypes(DirectQueryService queries, DataSource source, String schema,
                         List<SchemaObject> out) {
        for (Map<String, Object> row : queries.query(source, """
                SELECT t.typname AS name,
                       CASE t.typtype WHEN 'd' THEN 'domain'
                                      WHEN 'e' THEN 'enum'
                                      WHEN 'c' THEN 'composite'
                                      ELSE t.typtype::text END AS kind,
                       CASE
                         WHEN t.typtype = 'e' THEN
                           'CREATE TYPE ' || quote_ident(n.nspname) || '.'
                           || quote_ident(t.typname) || ' AS ENUM (' ||
                           (SELECT string_agg(quote_literal(e.enumlabel), ', '
                                              ORDER BY e.enumsortorder)
                              FROM pg_enum e WHERE e.enumtypid = t.oid) || ')'
                         WHEN t.typtype = 'd' THEN
                           'CREATE DOMAIN ' || quote_ident(n.nspname) || '.'
                           || quote_ident(t.typname) || ' AS '
                           || format_type(t.typbasetype, t.typtypmod)
                           || CASE WHEN t.typnotnull THEN ' NOT NULL' ELSE '' END
                           || coalesce(' DEFAULT ' || t.typdefault, '')
                           || coalesce((SELECT ' ' || string_agg(pg_get_constraintdef(c.oid), ' ')
                                          FROM pg_constraint c WHERE c.contypid = t.oid), '')
                         WHEN t.typtype = 'c' THEN
                           'CREATE TYPE ' || quote_ident(n.nspname) || '.'
                           || quote_ident(t.typname) || ' AS (' ||
                           (SELECT string_agg(quote_ident(a.attname) || ' '
                                              || format_type(a.atttypid, a.atttypmod),
                                              ', ' ORDER BY a.attnum)
                              FROM pg_attribute a
                             WHERE a.attrelid = t.typrelid AND a.attnum > 0
                               AND NOT a.attisdropped) || ')'
                         ELSE ''
                       END AS definition
                  FROM pg_type t
                  JOIN pg_namespace n ON n.oid = t.typnamespace
                 WHERE n.nspname = ?
                   AND t.typtype IN ('d', 'e', 'c')
                   /* Every table and view has an implicit composite type nobody declared. */
                   AND NOT EXISTS (SELECT 1 FROM pg_class c
                                    WHERE c.oid = t.typrelid
                                      AND c.relkind IN ('r', 'p', 'v', 'm', 'f'))
                 ORDER BY t.typname
                """, schema)) {
            out.add(SchemaObject.of(SchemaObject.TYPE, String.valueOf(row.get("name")),
                    String.valueOf(row.get("definition")),
                    SchemaObject.facts("kind", row.get("kind"))));
        }
    }

    /** Sequences, including the ones an identity column owns. */
    static void readSequences(DirectQueryService queries, DataSource source, String schema,
                         List<SchemaObject> out) {
        for (Map<String, Object> row : queries.query(source, """
                SELECT s.sequencename AS name, s.data_type, s.start_value, s.increment_by,
                       s.min_value, s.max_value, s.cycle,
                       owner.relname AS owned_table, a.attname AS owned_column
                  FROM pg_sequences s
                  JOIN pg_class c ON c.relname = s.sequencename
                  JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = s.schemaname
                  LEFT JOIN pg_depend d ON d.objid = c.oid AND d.deptype = 'a'
                       AND d.classid = 'pg_class'::regclass
                  LEFT JOIN pg_class owner ON owner.oid = d.refobjid
                  LEFT JOIN pg_attribute a ON a.attrelid = d.refobjid
                       AND a.attnum = d.refobjsubid
                 WHERE s.schemaname = ?
                 ORDER BY s.sequencename
                """, schema)) {
            // last_value is left out because it moves with every insert.
            // The wording is what CREATE SEQUENCE accepts back.
            String definition = row.get("data_type") + " START " + row.get("start_value")
                    + " INCREMENT " + row.get("increment_by")
                    + " MINVALUE " + row.get("min_value")
                    + " MAXVALUE " + row.get("max_value")
                    + (Boolean.TRUE.equals(row.get("cycle")) ? " CYCLE" : " NO CYCLE");
            // The owning column, so the sequence disappears with it as a serial's does.
            out.add(SchemaObject.of(SchemaObject.SEQUENCE, String.valueOf(row.get("name")),
                    definition, SchemaObject.facts("ownedTable", row.get("owned_table"),
                            "ownedColumn", row.get("owned_column"))));
        }
    }
}
