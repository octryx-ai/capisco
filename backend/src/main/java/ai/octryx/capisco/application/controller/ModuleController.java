package ai.octryx.capisco.application.controller;

import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.application.service.ModuleRegistry;
import ai.octryx.capisco.application.service.ModuleSwitch;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Installed modules (plugin JARs) - the basis for the UI mount contract. */
@RestController
@RequestMapping("/api/modules")
public class ModuleController {

    private final ModuleRegistry moduleRegistry;
    private final ApplicationAccessService applicationAccess;
    private final ModuleSwitch moduleSwitch;

    public ModuleController(ModuleRegistry moduleRegistry,
                            ApplicationAccessService applicationAccess,
                            ModuleSwitch moduleSwitch) {
        this.moduleRegistry = moduleRegistry;
        this.applicationAccess = applicationAccess;
        this.moduleSwitch = moduleSwitch;
    }

    /** The modules this user may see; the front end mounts module bundles from this list, so it must be filtered. */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<Map<String, Object>>> getModules() {
        return ResponseEntity.ok(moduleRegistry.getDescriptors().stream()
            // Switched off comes first: it is not about this user at all, and
            // it holds for an ADMIN too.
            .filter(m -> moduleSwitch.isOn(m.getId()))
            .filter(m -> applicationAccess.canSeeModule(m.getId()))
            .map(m -> {
            Map<String, Object> dto = new LinkedHashMap<>();
            dto.put("id", m.getId());
            dto.put("name", m.getName());
            dto.put("version", m.getVersion());
            dto.put("startPath", m.getStartPath());
            dto.put("uiBundlePath", m.getUiBundlePath());
            return dto;
        }).collect(Collectors.toList()));
    }
}
