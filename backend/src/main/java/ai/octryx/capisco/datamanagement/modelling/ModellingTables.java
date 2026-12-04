package ai.octryx.capisco.datamanagement.modelling;

import jakarta.persistence.EntityManager;

/** Creates and upgrades the tables behind schema models, stored plans and their runs. */
final class ModellingTables {

    private ModellingTables() {
    }

    static void createModelTables(EntityManager em) {
        em.createNativeQuery("""
            CREATE TABLE IF NOT EXISTS schema_model (
                id             BIGSERIAL PRIMARY KEY,
                uuid           varchar(64) NOT NULL UNIQUE,
                name           text        NOT NULL,
                description    text,
                datasource_id  bigint      NOT NULL,
                schema_name    text        NOT NULL,
                objects        jsonb       NOT NULL,
                content_hash   char(64)    NOT NULL,
                adopted_from   text,
                created_by     text,
                created_at     timestamp   NOT NULL DEFAULT now(),
                UNIQUE (datasource_id, schema_name, name)
            )
            """).executeUpdate();
        em.createNativeQuery("""
            CREATE TABLE IF NOT EXISTS schema_model_version (
                id            BIGSERIAL PRIMARY KEY,
                model_uuid    varchar(64) NOT NULL,
                version       int         NOT NULL,
                objects       jsonb       NOT NULL,
                content_hash  char(64)    NOT NULL,
                note          text,
                changed_by    text,
                changed_at    timestamp   NOT NULL DEFAULT now(),
                UNIQUE (model_uuid, version)
            )
            """).executeUpdate();
        em.createNativeQuery("""
            CREATE TABLE IF NOT EXISTS schema_model_acknowledged (
                id            BIGSERIAL PRIMARY KEY,
                model_uuid    varchar(64) NOT NULL,
                object_key    text        NOT NULL,
                reason        text,
                acknowledged_by text,
                acknowledged_at timestamp NOT NULL DEFAULT now(),
                UNIQUE (model_uuid, object_key)
            )
            """).executeUpdate();
    }

    static void createPlanTables(EntityManager em) {
        em.createNativeQuery("""
            CREATE TABLE IF NOT EXISTS schema_model_plan (
                id            BIGSERIAL PRIMARY KEY,
                uuid          varchar(64) NOT NULL UNIQUE,
                model_uuid    varchar(64) NOT NULL,
                datasource_id bigint      NOT NULL,
                schema_name   text        NOT NULL,
                fingerprint   char(64)    NOT NULL,
                search_path   text        NOT NULL,
                steps         jsonb       NOT NULL,
                step_count    int         NOT NULL,
                destructive   boolean     NOT NULL DEFAULT false,
                created_by    text,
                created_at    timestamp   NOT NULL DEFAULT now(),
                approved_by   text,
                approved_at   timestamp,
                rejected_by   text,
                rejected_at   timestamp,
                decision_note text
            )
            """).executeUpdate();
        // Added after the table existed on installations that already ran.
        for (String column : new String[] {
                "approved_by text", "approved_at timestamp", "rejected_by text",
                "rejected_at timestamp", "decision_note text",
                /*
                 * The objects as they stood when the plan was worked out, needed to describe the
                 * way back.
                 */
                "before_objects jsonb" }) {
            em.createNativeQuery("ALTER TABLE schema_model_plan"
                    + " ADD COLUMN IF NOT EXISTS " + column).executeUpdate();
        }
        em.createNativeQuery("""
            CREATE TABLE IF NOT EXISTS schema_model_run (
                id          BIGSERIAL PRIMARY KEY,
                plan_uuid   varchar(64) NOT NULL,
                outcome     varchar(24) NOT NULL,
                started_at  timestamp   NOT NULL DEFAULT now(),
                finished_at timestamp,
                actor       text,
                note        text,
                backend_pid int
            )
            """).executeUpdate();
        em.createNativeQuery(
                "ALTER TABLE schema_model_run ADD COLUMN IF NOT EXISTS backend_pid int")
                .executeUpdate();
        em.createNativeQuery("""
            CREATE TABLE IF NOT EXISTS schema_model_run_step (
                id          BIGSERIAL PRIMARY KEY,
                run_id      bigint      NOT NULL,
                ordinal     int         NOT NULL,
                action      text        NOT NULL,
                object_key  text        NOT NULL,
                statements  jsonb       NOT NULL,
                outcome     varchar(24) NOT NULL,
                started_at  timestamp   NOT NULL DEFAULT now(),
                finished_at timestamp,
                took_ms     bigint,
                error       text,
                UNIQUE (run_id, ordinal)
            )
            """).executeUpdate();
    }
}
