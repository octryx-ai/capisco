package ai.octryx.capisco.application;

import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.service.ModuleSwitch;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The off-switch rule on its own: not set (running), true (running), false (out of operation). */
class ModuleSwitchTest {

    private final ModuleSwitch moduleSwitch = new ModuleSwitch(null);

    @Test
    @DisplayName("Not set means running - a module registered before the switch existed")
    void absentMeansOn() {
        assertTrue(moduleSwitch.isOn(module(null)));
    }

    @Test
    @DisplayName("Switched off is off")
    void offMeansOff() {
        assertFalse(moduleSwitch.isOn(module(false)));
    }

    @Test
    @DisplayName("Switched on is on")
    void onMeansOn() {
        assertTrue(moduleSwitch.isOn(module(true)));
    }

    @Test
    @DisplayName("An application built here has no module to switch off")
    void applicationWithoutModuleIsAlwaysOn() {
        // Even with the flag set to false. Its pages ARE the application; there
        // is no JAR behind it that could stop answering, and reading the flag
        // here would take an application down through a switch that was never
        // meant for it.
        Application own = new Application();
        own.setModuleId(null);
        own.setModuleEnabled(false);

        assertTrue(moduleSwitch.isOn(own));
    }

    @Test
    @DisplayName("Nothing to judge is not a reason to close anything")
    void nullIsOn() {
        assertTrue(moduleSwitch.isOn((Application) null));
    }

    private static Application module(Boolean enabled) {
        Application app = new Application();
        app.setModuleId("alpha");
        app.setModuleEnabled(enabled);
        return app;
    }
}
