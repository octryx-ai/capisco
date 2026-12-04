package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Service to handle user context and access control for datasets
 */
@Service
public class UserContextService {
    
    private static final Logger logger = LoggerFactory.getLogger(UserContextService.class);
    
    private final UserRepository userRepository;
    
    @Autowired
    public UserContextService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }
    
    /** Memo for the duration of ONE call - see getCurrentUser(). */
    private static final String MEMO = UserContextService.class.getName() + ".user";

    /**
     * The logged-in user - loaded once per call, not ten times. Without the memo, the permission
     * check and the row-level security of a dataset query can take many times longer than the query
     * itself.
     */
    public Optional<User> getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        
        if (authentication == null || !authentication.isAuthenticated() || 
            "anonymousUser".equals(authentication.getPrincipal())) {
            logger.debug("No authenticated user found");
            return Optional.empty();
        }
        
        String username = authentication.getName();
        var request = RequestContextHolder.getRequestAttributes();
        if (request != null) {
            Object memo = request.getAttribute(MEMO, RequestAttributes.SCOPE_REQUEST);
            if (memo instanceof Optional<?> o) {
                @SuppressWarnings("unchecked")
                Optional<User> hits = (Optional<User>) o;
                if (hits.isEmpty() || username.equals(hits.get().getUsername())) {
                    return hits;
                }
            }
        }

        logger.debug("Looking up current user: {}", username);
        Optional<User> user = userRepository.findWithGroupsByUsername(username);
        if (user.isEmpty()) {
            logger.warn("Authenticated user '{}' not found in database", username);
        }
        if (request != null) {
            request.setAttribute(MEMO, user, RequestAttributes.SCOPE_REQUEST);
        }
        return user;
    }
    
    /**
     * Check if the current user has ADMIN role
     */
    public boolean isCurrentUserAdmin() {
        Optional<User> currentUser = getCurrentUser();
        if (currentUser.isEmpty()) {
            return false;
        }
        
        boolean isAdmin = isDatasetAdmin(currentUser.get());
        
        logger.debug("User '{}' admin status: {}", currentUser.get().getUsername(), isAdmin);
        return isAdmin;
    }
    
    /** The RLS clauses of the current user, from the user's group memberships. */
    @Transactional(readOnly = true)
    public List<String> getCurrentUserRlsClauses() {
        Optional<User> currentUser = getCurrentUser();
        if (currentUser.isEmpty()) {
            logger.debug("No current user found, returning empty RLS clauses");
            return List.of();
        }
        
        User user = currentUser.get();
        Set<Group> groups = user.getGroups();
        
        if (groups == null || groups.isEmpty()) {
            logger.debug("User '{}' has no groups, returning empty RLS clauses", user.getUsername());
            return List.of();
        }
        
        List<String> rlsClauses = rlsClauses(user);
        
        logger.debug("User '{}' has {} RLS clauses from {} groups", 
                    user.getUsername(), rlsClauses.size(), groups.size());
        
        return rlsClauses;
    }
    
    /**
     * Check if the current user has access to datasets
     * For now, this checks if user has any role, but can be extended for more specific checks
     */
    public boolean hasDatasetAccess() {
        Optional<User> currentUser = getCurrentUser();
        if (currentUser.isEmpty()) {
            return false;
        }
        
        User user = currentUser.get();
        // User must have at least one role to access datasets.
        boolean hasAccess = hasDatasetAccess(user);
        
        logger.debug("User '{}' dataset access: {}", user.getUsername(), hasAccess);
        return hasAccess;
    }
    
    /** Same dataset role gate for a fresh registered recipient, no impersonation. */
    public static boolean hasDatasetAccess(User subject) {
        return subject != null && subject.isActive() && subject.getRoles() != null && !subject.getRoles().isEmpty();
    }

    /** The query engine bypasses RLS only for the direct ADMIN role. */
    public static boolean isDatasetAdmin(User subject) {
        return subject != null && subject.isActive() && subject.getRoles() != null && subject.getRoles().contains("ADMIN");
    }

    public static List<String> rlsClauses(User subject) {
        if (subject == null || subject.getGroups() == null) return List.of();
        return subject.getGroups().stream().map(Group::getRowLevelSecurity)
                .filter(StringUtils::hasText).collect(Collectors.toList());
    }

    /** The user's groups, for debugging and audit; the collection is already read when the user is loaded. */
    @Transactional(readOnly = true)
    public Set<Group> getCurrentUserGroups() {
        Optional<User> currentUser = getCurrentUser();
        if (currentUser.isEmpty()) {
            return Set.of();
        }
        
        Set<Group> groups = currentUser.get().getGroups();
        return groups != null ? groups : Set.of();
    }
    
    /**
     * Get user's roles for debugging/audit purposes
     */
    public Set<String> getCurrentUserRoles() {
        Optional<User> currentUser = getCurrentUser();
        if (currentUser.isEmpty()) {
            return Set.of();
        }
        
        Set<String> roles = currentUser.get().getRoles();
        return roles != null ? roles : Set.of();
    }
    
    /**
     * Get a summary of current user's access context for logging
     */
    public String getCurrentUserAccessSummary() {
        Optional<User> currentUser = getCurrentUser();
        if (currentUser.isEmpty()) {
            return "No authenticated user";
        }
        
        User user = currentUser.get();
        Set<String> roles = getCurrentUserRoles();
        Set<Group> groups = getCurrentUserGroups();
        List<String> rlsClauses = getCurrentUserRlsClauses();
        
        return String.format("User: %s, Roles: %s, Groups: %d, RLS Clauses: %d", 
                           user.getUsername(), 
                           roles, 
                           groups.size(), 
                           rlsClauses.size());
    }
}
