package ai.octryx.capisco.role;

import ai.octryx.capisco.group.GroupRepository;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/** Application roles that groups carry; a role still assigned to a group cannot be deleted. */
@Service
public class AppRoleService {

    private final AppRoleRepository appRoleRepository;
    private final GroupRepository groupRepository;

    @Autowired
    public AppRoleService(AppRoleRepository appRoleRepository, GroupRepository groupRepository) {
        this.appRoleRepository = appRoleRepository;
        this.groupRepository = groupRepository;
    }

    @Transactional(readOnly = true)
    public List<AppRole> findAllRoles() {
        return appRoleRepository.findAll();
    }

    @Transactional(readOnly = true)
    public Optional<AppRole> findRoleById(Long id) {
        return appRoleRepository.findById(id);
    }

    @Transactional
    public AppRole createRole(AppRole appRole) {
        appRoleRepository.findByRoleName(appRole.getRoleName()).ifPresent(r -> {
            throw new IllegalArgumentException("Role with name '" + appRole.getRoleName() + "' already exists.");
        });
        return appRoleRepository.save(appRole);
    }

    @Transactional
    public AppRole updateRole(Long id, AppRole roleDetails) {
        AppRole existingRole = appRoleRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Role not found with id: " + id));

        appRoleRepository.findByRoleNameAndIdNot(roleDetails.getRoleName(), id).ifPresent(r -> {
             throw new IllegalArgumentException("Another role with name '" + roleDetails.getRoleName() + "' already exists.");
        });

        existingRole.setRoleName(roleDetails.getRoleName());
        existingRole.setDescription(roleDetails.getDescription());
        // The "technical" property belongs to the role and is maintained along
        // with it. A property the form shows but cannot save is worse than none:
        // the administrator believes the warning has been set.
        existingRole.setTechnical(roleDetails.isTechnical());

        return appRoleRepository.save(existingRole);
    }

    @Transactional
    public void deleteRole(Long id) {
        if (!appRoleRepository.existsById(id)) {
            throw new EntityNotFoundException("Role not found with id: " + id);
        }
        long groups = groupRepository.countByRoleId(id);
        if (groups > 0) {
            throw new IllegalStateException("The role is still assigned to " + groups + " group(s)");
        }
        appRoleRepository.deleteById(id);
    }
}
