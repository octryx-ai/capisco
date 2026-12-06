package ai.octryx.capisco.workspace;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A workspace theme keeps only known colour tokens as hex colours and a light or dark mode; nothing else reaches the shell. */
class WorkspaceThemeTest {

    @Test
    @DisplayName("Known tokens, their dark twins and the mode are kept; colours are normalised")
    void keepsKnownTokens() {
        Map<String, Object> raw = new LinkedHashMap<>();
        raw.put("accent", "#AD630E");
        raw.put("pageBackground", "#eee");
        raw.put("headerBackgroundDark", "#0b1016");
        raw.put("mode", "dark");
        assertEquals(Map.of("accent", "#ad630e", "pageBackground", "#eeeeee", "headerBackgroundDark", "#0b1016", "mode", "dark"),
                WorkspaceTheme.clean(raw));
    }

    @Test
    @DisplayName("CSS that is no colour, unknown keys and other modes are dropped, so a theme cannot inject styles")
    void dropsEverythingElse() {
        Map<String, Object> raw = new LinkedHashMap<>();
        raw.put("accent", "red; background:url(javascript:alert(1))");
        raw.put("sidebarText", "var(--x)");
        raw.put("fontFamily", "#ffffff");
        raw.put("mode", "neon");
        raw.put("headerText", 12);
        assertTrue(WorkspaceTheme.clean(raw).isEmpty());
        assertNull(WorkspaceTheme.write(raw));
    }

    @Test
    @DisplayName("Stored text reads back cleaned; unreadable text is no theme")
    void readsStoredText() {
        assertEquals(Map.of("accent", "#123456"), WorkspaceTheme.read("{\"accent\":\"#123456\",\"x\":\"y\"}"));
        assertTrue(WorkspaceTheme.read("not json").isEmpty());
        assertTrue(WorkspaceTheme.read(null).isEmpty());
    }
}
