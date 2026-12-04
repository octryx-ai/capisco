package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.security.JwtTokenProvider;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * The multi-tenancy key of the current operation: header {@code X-Tenant-Id}, else the JWT claim {@code tenant},
 * else {@value #DEFAULT_TENANT} (also on threads without a request). A component only to receive the token provider.
 */
@Component
public class TenantResolver {

    public static final String DEFAULT_TENANT = "default";
    public static final String TENANT_HEADER = "X-Tenant-Id";
    private static final String AUTH_HEADER = "Authorization";
    private static final String BEARER_PREFIX = "Bearer ";

    private static volatile JwtTokenProvider jwtTokenProvider;

    public TenantResolver(JwtTokenProvider tokenProvider) {
        setJwtTokenProvider(tokenProvider);
    }

    static void setJwtTokenProvider(JwtTokenProvider tokenProvider) {
        jwtTokenProvider = tokenProvider;
    }

    /** Never throws and never returns null or blank. */
    public static String resolveTenant() {
        try {
            RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
            if (!(attributes instanceof ServletRequestAttributes servletAttributes)) {
                return DEFAULT_TENANT;
            }
            HttpServletRequest request = servletAttributes.getRequest();

            String header = request.getHeader(TENANT_HEADER);
            if (header != null && !header.isBlank()) {
                return header.trim();
            }

            JwtTokenProvider provider = jwtTokenProvider;
            String auth = request.getHeader(AUTH_HEADER);
            if (provider != null && auth != null && auth.startsWith(BEARER_PREFIX)) {
                String tenant = provider.getTenantFromJWT(auth.substring(BEARER_PREFIX.length()));
                if (tenant != null && !tenant.isBlank()) {
                    return tenant.trim();
                }
            }
        } catch (Exception e) {
            // Tenant resolution must never break the actual operation.
        }
        return DEFAULT_TENANT;
    }
}
