package ai.octryx.capisco.user;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupDto;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class UserService {

    private static final Logger log = LoggerFactory.getLogger(UserService.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final GroupRepository groupRepository;
    private final TenantRepository tenantRepository;

    public UserService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       GroupRepository groupRepository,
                       TenantRepository tenantRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.groupRepository = groupRepository;
        this.tenantRepository = tenantRepository;
    }

    public List<UserDto> getAllUsers() {
        return userRepository.findAll().stream()
                .map(UserDto::new)
                .collect(Collectors.toList());
    }

    public Optional<UserDto> getUserById(Long id) {
        return userRepository.findById(id).map(UserDto::new);
    }

    @Transactional
    public UserDto createUser(CreateUserRequest request) {
        if (userRepository.existsByUsername(request.getUsername())) {
            throw new IllegalArgumentException("Error: Username is already taken!");
        }
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Error: Email is already in use!");
        }

        rejectAmbiguousTenantId(request.isAmbiguousTenantIdSent());

        User user = new User();
        user.setUsername(request.getUsername());
        user.setEmail(request.getEmail());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        // The administrator knows this password: the user replaces it at the first sign-in.
        user.setMustChangePassword(true);
        user.setFirstName(request.getFirstName());
        user.setLastName(request.getLastName());
        user.setActive(request.isActive());
        // The assignment decides what the user sees, the marker only labels what they do.
        user.setAssignedTenant(tenantFor(request.getAssignedTenantId()));
        user.setTenantMarker(normalizeMarker(request.getTenantMarker()));

        user.setRoles(roles(request.getRoles()));
        if (request.getGroups() != null && !request.getGroups().isEmpty()) {
            user.setGroups(groups(request.getGroups()));
        }

        User savedUser = userRepository.save(user);
        log.info("Created new user: {}", savedUser.getEmail());
        return new UserDto(savedUser);
    }

    @Transactional
    public Optional<UserDto> updateUser(Long id, UpdateUserRequest request) {
        Optional<User> userOptional = userRepository.findById(id);
        if (userOptional.isEmpty()) {
            return Optional.empty();
        }

        rejectAmbiguousTenantId(request.isAmbiguousTenantIdSent());

        User user = userOptional.get();
        String currentUsername = getCurrentUsername();

        if (!user.getUsername().equals(request.getUsername()) && userRepository.existsByUsername(request.getUsername())) {
            throw new IllegalArgumentException("Error: Username is already taken!");
        }
        if (!user.getEmail().equals(request.getEmail()) && userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Error: Email is already in use!");
        }

        user.setUsername(request.getUsername());
        user.setEmail(request.getEmail());
        user.setFirstName(request.getFirstName());
        user.setLastName(request.getLastName());

        // Only what the caller sent is touched: a form must not clear an assignment it never showed.
        if (request.isAssignedTenantIdSent()) {
            Tenant assignment = tenantFor(request.getAssignedTenantId());
            if (!java.util.Objects.equals(user.getAssignedTenantId(),
                    assignment != null ? assignment.getId() : null)) {
                log.info("Tenant assignment of user '{}' changed from {} to {}",
                        user.getUsername(), user.getAssignedTenantId(),
                        assignment != null ? assignment.getId() : null);
            }
            user.setAssignedTenant(assignment);
        }
        if (request.isTenantMarkerSent()) {
            user.setTenantMarker(normalizeMarker(request.getTenantMarker()));
        }

        Set<String> requestedRoles = roles(request.getRoles());
        boolean removingAllAdminRoles =
            user.getRoles().contains("ADMIN") &&
            !requestedRoles.contains("ADMIN");

        if (removingAllAdminRoles) {
            long adminCount = userRepository.countByRolesContaining("ADMIN");

            if (adminCount <= 1) {
                log.warn("Attempt to remove the role from the last administrator (ID: {}, Username: {})", id, user.getUsername());
                throw new IllegalArgumentException("Cannot remove the ADMIN role from the last administrator.");
            }

            boolean changingOwnRole = user.getUsername().equals(currentUsername);
            if (changingOwnRole) {
                log.warn("Admin user ({}) attempted to remove their own ADMIN role.", currentUsername);
                throw new IllegalArgumentException("Administrators cannot remove their own ADMIN role.");
            }
        }

        user.setRoles(new HashSet<>(requestedRoles));

        if (request.getGroups() != null) {
            user.setGroups(groups(request.getGroups()));
        }

        try {
            User updatedUser = userRepository.save(user);
            log.info("Updated user (via PUT): {} (Username: {})", updatedUser.getEmail(), updatedUser.getUsername());
            return Optional.of(new UserDto(updatedUser));
        } catch (Exception e) {
            log.error("Error saving updated user with ID: {}", id, e);
            throw new RuntimeException("Database error during user update.", e);
        }
    }

    @Transactional
    public boolean deleteUser(Long id) {
        String currentUsername = getCurrentUsername();
        Optional<User> userToDelete = userRepository.findById(id);

        if (userToDelete.isPresent() && userToDelete.get().getUsername().equals(currentUsername)) {
            throw new IllegalArgumentException("You cannot delete your own account.");
        }

        if (userToDelete.isPresent() && userToDelete.get().getRoles().contains("ADMIN")) {
            long adminCount = userRepository.countByRolesContaining("ADMIN");
            if (adminCount <= 1) {
                 log.warn("Attempt to delete the last administrator (ID: {}, Username: {})", id, userToDelete.get().getUsername());
                 throw new IllegalArgumentException("Cannot delete the last administrator.");
            }
        }

        if (userToDelete.isPresent()) {
            userRepository.deleteById(id);
            log.info("Deleted user with ID: {} (Username: {})", id, userToDelete.get().getUsername());
            return true;
        }
        return false;
    }

    @Transactional
    public Optional<UserDto> toggleUserStatus(Long id, boolean isActive) {
        String currentUsername = getCurrentUsername();
        Optional<User> userOptional = userRepository.findById(id);
        if (userOptional.isEmpty()) {
            return Optional.empty();
        }
        User user = userOptional.get();

        if (user.getUsername().equals(currentUsername) && !isActive) {
            throw new IllegalArgumentException("You cannot deactivate your own account.");
        }

        if (!isActive && user.getRoles().contains("ADMIN")) {
             long adminCount = userRepository.countByRolesContaining("ADMIN");
             if (adminCount <= 1) {
                 log.warn("Attempt to deactivate the last administrator via toggle (ID: {}, Username: {})", id, user.getUsername());
                 throw new IllegalArgumentException("Cannot deactivate the last administrator.");
             }
        }

        if (user.isActive() && !isActive) {
            // A deactivated account keeps no session.
            user.revokeSessions();
        }
        user.setActive(isActive);
        User updatedUser = userRepository.save(user);
        log.info("Toggled status for user {} (Username: {}): isActive={}", updatedUser.getEmail(), updatedUser.getUsername(), isActive);
        return Optional.of(new UserDto(updatedUser));
    }

    @Transactional
    public Optional<UserDto> resetPassword(Long id, String newPassword) {
        Optional<User> userOptional = userRepository.findById(id);
        if (userOptional.isEmpty()) {
            return Optional.empty();
        }
        User user = userOptional.get();
        user.setPassword(passwordEncoder.encode(newPassword));
        // Set by an administrator: the user replaces it at the next sign-in.
        user.setMustChangePassword(true);
        // Tokens issued with the old password stop working now, not in seven days.
        user.revokeSessions();
        User updatedUser = userRepository.save(user);
        log.info("Reset password for user: {} (Username: {})", updatedUser.getEmail(), updatedUser.getUsername());
        return Optional.of(new UserDto(updatedUser));
    }

    /** Roles in upper case; USER when none are given. */
    private static Set<String> roles(java.util.Collection<String> requested) {
        if (requested == null || requested.isEmpty()) {
            return Set.of("USER");
        }
        return requested.stream().map(String::toUpperCase).collect(Collectors.toSet());
    }

    private Set<Group> groups(java.util.Collection<GroupDto> requested) {
        return requested.stream()
                .filter(groupDto -> groupDto.getId() != null)
                .map(groupDto -> groupRepository.findById(groupDto.getId()))
                .filter(Optional::isPresent)
                .map(Optional::get)
                .collect(Collectors.toSet());
    }

    // A blank marker is stored as null: no tenant claim, the "default" fallback stays.
    private String normalizeMarker(String marker) {
        if (marker == null || marker.isBlank()) {
            return null;
        }
        return marker.trim();
    }

    /** A caller who still sends the ambiguous "tenantId" is told to choose assignment or marker. */
    private void rejectAmbiguousTenantId(boolean sent) {
        if (sent) {
            throw new IllegalArgumentException(UpdateUserRequest.AMBIGUOUS_TENANT_ID);
        }
    }

    /** The tenant an assignment points at, null for none; an unknown id is refused, never dropped. */
    private Tenant tenantFor(Long assignedTenantId) {
        if (assignedTenantId == null) {
            return null;
        }
        return tenantRepository.findById(assignedTenantId)
                .orElseThrow(() -> new IllegalArgumentException(
                        "There is no tenant with id " + assignedTenantId + "."));
    }

    private String getCurrentUsername() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || authentication.getPrincipal().equals("anonymousUser")) {
            throw new IllegalStateException("User not authenticated.");
        }
        return authentication.getName();
    }
}
