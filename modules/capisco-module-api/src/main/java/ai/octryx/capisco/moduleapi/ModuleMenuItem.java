package ai.octryx.capisco.moduleapi;

import java.util.List;

/** A menu item a module ships for its application. */
public record ModuleMenuItem(String title, String path, String icon, List<String> roles) {
    public ModuleMenuItem(String title, String path, String icon) {
        this(title, path, icon, List.of());
    }
}
