package ai.octryx.capisco.workflow.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

/** Role checks of authorization nodes: denied roles first, then required roles (ANY, ALL or NONE). */
@Service
public class RoleAuthorizationService {
    
    private static final Logger logger = LoggerFactory.getLogger(RoleAuthorizationService.class);
    
    @SuppressWarnings("unchecked")
    public AuthorizationResult checkAuthorization(
            String username, 
            List<String> userRoles,
            Map<String, Object> authConfig) {
        
        logger.debug("Checking authorization for user: {} with roles: {}", username, userRoles);
        
        if (userRoles == null || userRoles.isEmpty()) {
            return AuthorizationResult.denied("User has no roles assigned", "NO_ROLES");
        }
        
        List<String> requiredRoles = (List<String>) authConfig.get("requiredRoles");
        List<String> deniedRoles = (List<String>) authConfig.get("deniedRoles");
        String checkType = (String) authConfig.getOrDefault("checkType", "ANY");
        
        if (deniedRoles != null && !deniedRoles.isEmpty()) {
            for (String deniedRole : deniedRoles) {
                if (userRoles.contains(deniedRole)) {
                    logger.debug("User {} has denied role: {}", username, deniedRole);
                    return AuthorizationResult.denied("Access denied for role: " + deniedRole, "ROLE_DENIED");
                }
            }
        }
        
        if (requiredRoles != null && !requiredRoles.isEmpty()) {
            boolean hasRequiredRole = false;
            
            switch (checkType.toUpperCase()) {
                case "ALL":
                    hasRequiredRole = userRoles.containsAll(requiredRoles);
                    break;
                case "NONE":
                    hasRequiredRole = requiredRoles.stream().noneMatch(userRoles::contains);
                    break;
                case "ANY":
                default:
                    hasRequiredRole = requiredRoles.stream().anyMatch(userRoles::contains);
                    break;
            }
            
            if (!hasRequiredRole) {
                logger.debug("User {} does not have required roles. Required: {}, Has: {}", 
                           username, requiredRoles, userRoles);
                return AuthorizationResult.denied("Missing required role(s)", "INSUFFICIENT_ROLES");
            }
        }
        
        logger.debug("Authorization granted for user: {}", username);
        return AuthorizationResult.granted();
    }
    
    public static class AuthorizationResult {
        private final boolean authorized;
        private final String message;
        private final String errorCode;
        
        private AuthorizationResult(boolean authorized, String message, String errorCode) {
            this.authorized = authorized;
            this.message = message;
            this.errorCode = errorCode;
        }
        
        public static AuthorizationResult granted() {
            return new AuthorizationResult(true, "Authorization granted", null);
        }
        
        public static AuthorizationResult denied(String message, String errorCode) {
            return new AuthorizationResult(false, message, errorCode);
        }
        
        public boolean isAuthorized() {
            return authorized;
        }
        
        public String getMessage() {
            return message;
        }
        
        public String getErrorCode() {
            return errorCode;
        }
        
        @Override
        public String toString() {
            return "AuthorizationResult{" +
                   "authorized=" + authorized +
                   ", message='" + message + '\'' +
                   ", errorCode='" + errorCode + '\'' +
                   '}';
        }
    }
}