package ai.octryx.capisco.ui;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** The count settings land inside a script element - only digits may. */
class CountSettingsInjectionTest {

    @Test
    void onlyPlainNumbersPass() {
        assertEquals("1500", UserInterfaceConfig.digitsOnly(" 1500 "));
        assertEquals("", UserInterfaceConfig.digitsOnly(null));
        assertEquals("", UserInterfaceConfig.digitsOnly(""));
        assertEquals("", UserInterfaceConfig.digitsOnly("1000\";alert(1);//"));
        assertEquals("", UserInterfaceConfig.digitsOnly("-5"));
        assertEquals("", UserInterfaceConfig.digitsOnly("1e9"));
    }
}
