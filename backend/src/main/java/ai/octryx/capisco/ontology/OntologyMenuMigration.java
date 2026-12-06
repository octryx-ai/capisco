package ai.octryx.capisco.ontology;

import ai.octryx.capisco.instance.CompletedMigrations;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

/**
 * Gives an installation from before the ontology the Administration entry Data Management &gt; Ontology, once. A fresh
 * installation already has it from the menu seed, and an entry an administrator removed later stays removed.
 */
@Component
@Order(300)
public class OntologyMenuMigration implements ApplicationRunner {

    static final String NAME = "ontology-admin-menu-entry";
    static final String PATH = "/ontology";
    static final String SECTION = "Data Management";
    private static final Logger log = LoggerFactory.getLogger(OntologyMenuMigration.class);

    private final JdbcTemplate jdbc;
    private final CompletedMigrations migrations;

    public OntologyMenuMigration(JdbcTemplate jdbc, CompletedMigrations migrations) {
        this.jdbc = jdbc;
        this.migrations = migrations;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!migrations.claim(NAME)) return;
        try {
            log.info("Administration menu entry for the ontology: {}", addEntry());
        } catch (RuntimeException e) {
            migrations.release(NAME);
            log.warn("Administration menu entry for the ontology not added, retried at the next start: {}", e.getMessage());
        }
    }

    /** Adds the entry under the administration section Data Management unless some menu entry opens the editor already. */
    String addEntry() {
        Integer present = jdbc.queryForObject("SELECT count(*) FROM menu_items WHERE path = ?", Integer.class, PATH);
        if (present != null && present > 0) return "already present";
        List<Long> sections = jdbc.queryForList("SELECT id FROM menu_items WHERE type = 'section' AND application_id IS NULL "
                + "AND title = ? ORDER BY id", Long.class, SECTION);
        if (sections.isEmpty()) return "no administration section '" + SECTION + "', nothing added";
        String uuid = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO menu_items (title, path, icon, position, parent_id, type, visible, external, uuid) "
                + "VALUES ('Ontology', ?, 'Network', 25, ?, 'item', true, false, ?)", PATH, sections.get(0), uuid);
        Long id = jdbc.queryForObject("SELECT id FROM menu_items WHERE uuid = ?", Long.class, uuid);
        jdbc.update("INSERT INTO menu_item_roles (menu_item_id, role) VALUES (?, 'ADMIN')", id);
        return "added under " + SECTION;
    }
}
