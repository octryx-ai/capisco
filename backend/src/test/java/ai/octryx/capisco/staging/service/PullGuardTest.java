package ai.octryx.capisco.staging.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class PullGuardTest {

    private static final Map<String, String> BASE = Map.of("pages/a.json", "A", "pages/b.json", "B");

    @Test
    @DisplayName("A file changed here and different in the repository is a conflict")
    void localChangeOverwritten() {
        var current = Map.of("pages/a.json", "A-tuned", "pages/b.json", "B");
        var incoming = Map.of("pages/a.json", "A", "pages/b.json", "B2");
        assertEquals(List.of("pages/a.json"), PullGuard.conflicts(BASE, current, incoming, false));
    }

    @Test
    @DisplayName("An export that comes back unchanged is no conflict")
    void roundTripIsFine() {
        var current = Map.of("pages/a.json", "A-tuned", "pages/b.json", "B");
        var incoming = Map.of("pages/a.json", "A-tuned", "pages/b.json", "B");
        assertTrue(PullGuard.conflicts(BASE, current, incoming, true).isEmpty());
    }

    @Test
    @DisplayName("New in the repository, untouched here: no conflict")
    void repositoryNewsAreFine() {
        var incoming = Map.of("pages/a.json", "A2", "pages/b.json", "B2", "pages/c.json", "C");
        assertTrue(PullGuard.conflicts(BASE, BASE, incoming, true).isEmpty());
    }

    @Test
    @DisplayName("Created here: deleted only by a mirror, so a conflict only then")
    void createdHere() {
        var current = Map.of("pages/a.json", "A", "pages/b.json", "B", "pages/new.json", "N");
        assertTrue(PullGuard.conflicts(BASE, current, BASE, false).isEmpty());
        assertEquals(List.of("pages/new.json"), PullGuard.conflicts(BASE, current, BASE, true));
    }

    @Test
    @DisplayName("Deleted here (say, an uninstalled pack) and still in the repository: brought back, nothing overwritten")
    void deletedHere() {
        var current = Map.of("pages/b.json", "B");
        assertTrue(PullGuard.conflicts(BASE, current, BASE, false).isEmpty());
        assertTrue(PullGuard.conflicts(BASE, Map.of(), Map.of("pages/a.json", "A2", "pages/b.json", "B"), true).isEmpty());
    }

    @Test
    @DisplayName("Without a baseline every change the pull makes counts")
    void noBaseline() {
        var incoming = Map.of("pages/a.json", "A2", "pages/b.json", "B");
        assertEquals(List.of("pages/a.json"), PullGuard.conflicts(null, BASE, incoming, false));
    }

    @Test
    @DisplayName("The manifest never counts")
    void manifestIgnored() {
        assertFalse(PullGuard.hashes(Map.of("manifest.json", "{}", "a/b.json", "x")).containsKey("manifest.json"));
        assertTrue(PullGuard.conflicts(Map.of(), Map.of("manifest.json", "1"), Map.of("manifest.json", "2"), true).isEmpty());
    }
}
