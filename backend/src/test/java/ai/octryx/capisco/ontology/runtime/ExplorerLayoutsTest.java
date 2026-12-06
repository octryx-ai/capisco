package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Explorer layouts belong to one user, per workspace and start object, and stay within their bounds. */
class ExplorerLayoutsTest {

    private ExplorerLayouts layouts;

    @BeforeEach
    void setUp() {
        layouts = new ExplorerLayouts(new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:layouts" + System.nanoTime()
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "")));
        OwnershipTestDb.signIn("ada", "USER");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private static ExplorerLayout layout(int limit, String relation) {
        return new ExplorerLayout(limit, List.of(new ExplorerLayout.Step("customer:1", relation, "backward")),
                Map.of("customer:1", new ExplorerLayout.Position(10, 20)));
    }

    @Test
    void aLayoutIsKeptPerUserWorkspaceAndStartObject() {
        layouts.save("shop", "customer", "1", layout(10, "order_customer"));
        layouts.save("shop", "customer", "1", layout(25, "order_customer"));
        assertEquals(25, layouts.find("shop", "customer", "1").orElseThrow().limit(), "saving again replaces it");
        assertEquals(20, layouts.find("shop", "customer", "1").orElseThrow().positions().get("customer:1").y());
        assertTrue(layouts.find("shop", "customer", "2").isEmpty());
        assertTrue(layouts.find("other", "customer", "1").isEmpty());

        OwnershipTestDb.signIn("bob", "USER");
        assertTrue(layouts.find("shop", "customer", "1").isEmpty(), "another user never sees it");
        layouts.delete("shop", "customer", "1");
        OwnershipTestDb.signIn("ada", "USER");
        assertTrue(layouts.find("shop", "customer", "1").isPresent(), "bob's delete leaves ada's layout alone");
        layouts.delete("shop", "customer", "1");
        assertTrue(layouts.find("shop", "customer", "1").isEmpty());
    }

    @Test
    void layoutsBeyondTheBoundsOrMalformedAreRefused() {
        assertThrows(IllegalArgumentException.class, () -> layouts.save("shop", "customer", "1", layout(7, "r")));
        List<ExplorerLayout.Step> many = new ArrayList<>();
        for (int i = 0; i <= ExplorerLayouts.MAX_STEPS; i++) many.add(new ExplorerLayout.Step("customer:1", "r", "forward"));
        assertThrows(IllegalArgumentException.class,
                () -> layouts.save("shop", "customer", "1", new ExplorerLayout(10, many, Map.of())));
        Map<String, ExplorerLayout.Position> cards = new HashMap<>();
        for (int i = 0; i <= ExplorerLayouts.MAX_POSITIONS; i++) cards.put("customer:" + i, new ExplorerLayout.Position(0, 0));
        assertThrows(IllegalArgumentException.class,
                () -> layouts.save("shop", "customer", "1", new ExplorerLayout(10, List.of(), cards)));
        assertThrows(IllegalArgumentException.class, () -> layouts.save("shop", "customer", "1", new ExplorerLayout(10,
                List.of(new ExplorerLayout.Step("customer:1", "r", "sideways")), Map.of())));
        assertThrows(IllegalArgumentException.class, () -> layouts.save("shop", "customer", "1", new ExplorerLayout(10,
                List.of(), Map.of("customer:1", new ExplorerLayout.Position(Double.NaN, 0)))));
        assertTrue(layouts.find("shop", "customer", "1").isEmpty());
    }
}
