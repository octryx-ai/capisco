package ai.octryx.capisco.application.service;

import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Whether the module behind an application is in operation: off means no tile, menu, module list entry, bundle,
 * and 404 on its REST paths for everyone; unlike {@code active} or a role it also binds an ADMIN. Absence means on.
 */
@Service
public class ModuleSwitch {

    private final ApplicationRepository applicationRepository;

    public ModuleSwitch(ApplicationRepository applicationRepository) {
        this.applicationRepository = applicationRepository;
    }

    /**
     * The rule itself, free of any lookup - readable, testable, and callable
     * where the row is already at hand.
     */
    public boolean isOn(Application application) {
        if (application == null || application.getModuleId() == null) {
            return true; // nothing with a module behind it to switch off
        }
        return !Boolean.FALSE.equals(application.getModuleEnabled());
    }

    /** Is the module with this id in operation? */
    @Transactional(readOnly = true)
    public boolean isOn(String moduleId) {
        if (moduleId == null) {
            return true;
        }
        return applicationRepository.findAll().stream()
                .filter(app -> moduleId.equals(app.getModuleId()))
                .findFirst()
                .map(this::isOn)
                .orElse(true); // no row yet: the module is running
    }
}
