package ai.octryx.capisco.instance;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Remembers which one-time startup migrations ran on this installation, so a change an administrator made afterwards
 * is never undone. The insert decides which of several starting instances runs it, outside any transaction, since a
 * lost race is a duplicate key that would abort one.
 */
@Component
public class CompletedMigrations {

    private final JdbcTemplate jdbc;
    private volatile boolean ready;

    public CompletedMigrations(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private void ensure() {
        if (ready) return;
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS completed_migrations (
                name         varchar(120) PRIMARY KEY,
                completed_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """);
        ready = true;
    }

    /** Marks the migration done; true only for the first caller, who then runs it. */
    public boolean claim(String name) {
        ensure();
        try {
            return jdbc.update("INSERT INTO completed_migrations (name) SELECT ? WHERE NOT EXISTS "
                    + "(SELECT 1 FROM completed_migrations WHERE name = ?)", name, name) == 1;
        } catch (DuplicateKeyException anotherInstance) {
            return false;
        }
    }

    /** Takes the mark back after the migration failed, so the next start tries again. */
    public void release(String name) {
        ensure();
        jdbc.update("DELETE FROM completed_migrations WHERE name = ?", name);
    }
}
