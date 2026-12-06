package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyJson;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Each user's explorer layout per workspace and start object, kept in the application database so it follows the
 * user to another browser and never shows to someone else on a shared one. Bounded in steps and cards.
 */
@Service
public class ExplorerLayouts {

    static final int MAX_STEPS = 100;
    static final int MAX_POSITIONS = 300;
    static final int MAX_REF = 300;
    private static final Set<Integer> LIMITS = Set.of(5, 10, 25, 50);

    private final JdbcTemplate jdbc;
    private volatile boolean ready;

    public ExplorerLayouts(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private void ensure() {
        if (ready) return;
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS ontology_explorer_layouts (
                username   varchar(255) NOT NULL,
                workspace  varchar(80)  NOT NULL,
                start_ref  varchar(600) NOT NULL,
                layout     text         NOT NULL,
                updated_at timestamp    NOT NULL,
                PRIMARY KEY (username, workspace, start_ref)
            )
            """);
        ready = true;
    }

    public Optional<ExplorerLayout> find(String workspace, String type, String id) {
        ensure();
        List<String> found = jdbc.queryForList("SELECT layout FROM ontology_explorer_layouts WHERE username = ? "
                + "AND workspace = ? AND start_ref = ?", String.class, user(), scope(workspace), start(type, id));
        if (found.isEmpty()) return Optional.empty();
        try {
            return Optional.of(OntologyJson.mapper().readValue(found.get(0), ExplorerLayout.class));
        } catch (Exception unreadable) {
            return Optional.empty();
        }
    }

    /** Keeps the layout for the signed-in user; refuses one beyond the bounds or with malformed steps. */
    public ExplorerLayout save(String workspace, String type, String id, ExplorerLayout layout) {
        ensure();
        ExplorerLayout clean = checked(layout);
        String json;
        try {
            json = OntologyJson.mapper().writeValueAsString(clean);
        } catch (Exception e) {
            throw new IllegalArgumentException("The layout cannot be written.");
        }
        Object[] key = {user(), scope(workspace), start(type, id)};
        Timestamp now = Timestamp.from(Instant.now());
        int updated = jdbc.update("UPDATE ontology_explorer_layouts SET layout = ?, updated_at = ? WHERE username = ? "
                + "AND workspace = ? AND start_ref = ?", json, now, key[0], key[1], key[2]);
        if (updated == 0) {
            jdbc.update("INSERT INTO ontology_explorer_layouts (username, workspace, start_ref, layout, updated_at) "
                    + "VALUES (?, ?, ?, ?, ?)", key[0], key[1], key[2], json, now);
        }
        return clean;
    }

    public void delete(String workspace, String type, String id) {
        ensure();
        jdbc.update("DELETE FROM ontology_explorer_layouts WHERE username = ? AND workspace = ? AND start_ref = ?",
                user(), scope(workspace), start(type, id));
    }

    static ExplorerLayout checked(ExplorerLayout layout) {
        if (layout == null) throw new IllegalArgumentException("No layout.");
        if (!LIMITS.contains(layout.limit())) throw new IllegalArgumentException("The step limit is 5, 10, 25 or 50.");
        if (layout.steps().size() > MAX_STEPS) throw new IllegalArgumentException("At most " + MAX_STEPS + " steps.");
        if (layout.positions().size() > MAX_POSITIONS) throw new IllegalArgumentException("At most " + MAX_POSITIONS + " cards.");
        for (ExplorerLayout.Step step : layout.steps()) {
            if (!ref(step.from()) || !ref(step.relation()) || !Set.of("forward", "backward").contains(step.direction())) {
                throw new IllegalArgumentException("A step names a node, a relation and forward or backward.");
            }
        }
        Map<String, ExplorerLayout.Position> positions = new LinkedHashMap<>();
        layout.positions().forEach((node, p) -> {
            if (!ref(node) || p == null || !Double.isFinite(p.x()) || !Double.isFinite(p.y())) {
                throw new IllegalArgumentException("A card position names a node and finite coordinates.");
            }
            positions.put(node, p);
        });
        return new ExplorerLayout(layout.limit(), layout.steps(), positions);
    }

    private static boolean ref(String text) {
        return text != null && !text.isBlank() && text.length() <= MAX_REF;
    }

    private static String scope(String workspace) {
        return workspace == null ? "" : workspace;
    }

    private static String start(String type, String id) {
        String ref = type + ":" + id;
        if (ref.length() > MAX_REF) throw new IllegalArgumentException("The object reference is too long.");
        return ref;
    }

    private static String user() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getName() == null) throw new IllegalStateException("Nobody is signed in.");
        return auth.getName();
    }
}
