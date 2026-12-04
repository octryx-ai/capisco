package ai.octryx.capisco.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.io.IOException;
import java.util.Collection;
import java.util.List;
import java.util.stream.Collectors;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtTokenProvider tokenProvider;
    private final RepositoryUserDetailsService userDetailsService;
    private static final Logger logger = LoggerFactory.getLogger(JwtAuthenticationFilter.class);
    
    public JwtAuthenticationFilter(JwtTokenProvider tokenProvider, RepositoryUserDetailsService userDetailsService) {
        this.tokenProvider = tokenProvider;
        this.userDetailsService = userDetailsService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        // Already authenticated by an earlier filter (the sign-in proxy's headers):
        // that identity wins over any token the browser still holds.
        var existing = SecurityContextHolder.getContext().getAuthentication();
        if (existing != null && existing.isAuthenticated()
                && !(existing instanceof org.springframework.security.authentication.AnonymousAuthenticationToken)) {
            filterChain.doFilter(request, response);
            return;
        }
        try {
            // Log the received request information
            logger.debug("Processing request: {} {}", request.getMethod(), request.getRequestURI());
            
            // Whether a token came - never its value: it is a bearer credential,
            // and DEBUG logs are read by more people than should hold one.
            String authHeader = request.getHeader("Authorization");
            if (authHeader != null) {
                logger.debug("Authorization header present");
            } else {
                logger.debug("No Authorization header found");
            }
            
            String jwt = getJwtFromRequest(request);

            if (StringUtils.hasText(jwt)) {
                logger.debug("JWT token found in request");
                
                if (tokenProvider.validateToken(jwt)) {
                    logger.debug("JWT token is valid");
                    
                    String username = tokenProvider.getUsernameFromJWT(jwt);
                    logger.debug("Username from JWT: {}", username);
                    if (!sessionIsCurrent(username, tokenProvider.getSessionStampFromJWT(jwt))) {
                        // Password set, reset or changed, account deactivated or
                        // deleted since the token was issued: it opens nothing.
                        logger.info("Refused a token of '{}' issued before its credentials changed", username);
                        filterChain.doFilter(request, response);
                        return;
                    }
                    
                    // Extract roles directly from JWT token
                    List<String> roles = tokenProvider.getRolesFromJWT(jwt);
                    logger.debug("Roles from JWT: {}", roles);
                    
                    // Create authorities with ROLE_ prefix if needed
                    List<GrantedAuthority> authorities = roles.stream()
                        .map(role -> {
                            String authority = role.startsWith("ROLE_") ? role : "ROLE_" + role;
                            return new SimpleGrantedAuthority(authority);
                        })
                        .collect(Collectors.toList());
                    
                    logger.debug("Created authorities: {}", authorities.stream()
                        .map(GrantedAuthority::getAuthority)
                        .collect(Collectors.joining(", ")));
                    
                    // Create a user details object
                    UserDetails userDetails = new org.springframework.security.core.userdetails.User(
                        username, "", authorities);
                    
                    // Create the authentication token
                    UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                        userDetails, null, authorities);
                    
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

                    // Set authentication in context
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                    if (tokenProvider.isPasswordChangeRequired(jwt)) {
                        request.setAttribute(PasswordChangeGate.REQUIRED, Boolean.TRUE);
                    }
                    
                    logger.info("Authentication set for user '{}' with authorities: {}", 
                              username, 
                              authorities.stream()
                                  .map(GrantedAuthority::getAuthority)
                                  .collect(Collectors.joining(", ")));
                } else {
                    logger.warn("JWT token validation failed");
                }
            } else {
                logger.debug("No JWT token found in request");
            }
        } catch (Exception ex) {
            logger.error("Could not set user authentication in security context", ex);
        }

        filterChain.doFilter(request, response);
    }

    /** Fail closed: no stamp, no user, an inactive user or any error means "not current". */
    private boolean sessionIsCurrent(String username, String stamp) {
        if (stamp == null || username == null || userDetailsService == null) {
            return false;
        }
        try {
            return stamp.equals(userDetailsService.currentSessionStamp(username));
        } catch (RuntimeException e) {
            return false;
        }
    }

    private String getJwtFromRequest(HttpServletRequest request) {
        String bearerToken = request.getHeader("Authorization");
        
        if (StringUtils.hasText(bearerToken)) {
            // Try with 'Bearer ' prefix
            if (bearerToken.startsWith("Bearer ")) {
                logger.debug("Extracting token with 'Bearer ' prefix");
                return bearerToken.substring(7);
            }
            // Try with 'bearer ' prefix (lowercase)
            else if (bearerToken.startsWith("bearer ")) {
                logger.debug("Extracting token with 'bearer ' prefix");
                return bearerToken.substring(7);
            }
            // Try with no space after Bearer
            else if (bearerToken.startsWith("Bearer")) {
                logger.debug("Extracting token with 'Bearer' prefix (no space)");
                return bearerToken.substring(6);
            }
            // Try to use the whole header if it looks like a JWT
            else if (bearerToken.contains(".") && bearerToken.split("\\.").length == 3) {
                logger.debug("Using entire Authorization header as JWT token");
                return bearerToken;
            }
            
            logger.debug("Authorization header present but not in expected format");
        }
        
        // Only the Authorization header: a token in the URL ends up in access logs,
        // browser history and Referer headers.
        return null;
    }
}
