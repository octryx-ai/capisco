package ai.octryx.capisco.application.fixture;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.moduleapi.ModuleMenuItem;

import java.util.List;

/** Test-only: a module application contributed through ServiceLoader, with nothing but the module API. */
public class SampleModuleDescriptor implements CapiscoModuleDescriptor {
    @Override public String getId() { return "sample"; }
    @Override public String getName() { return "Sample"; }
    @Override public String getVersion() { return "1.0.0"; }
    @Override public String getDescription() { return "A sample module"; }
    @Override public String getIcon() { return "box"; }
    @Override public String getColor() { return "#336699"; }
    @Override public String getStartPath() { return "/sample"; }
    @Override public List<ModuleMenuItem> getMenuItems() { return List.of(); }
    @Override public List<String> getApiPathPrefixes() { return List.of("/api/sample"); }
}
