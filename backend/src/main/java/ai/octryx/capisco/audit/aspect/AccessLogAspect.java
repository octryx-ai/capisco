package ai.octryx.capisco.audit.aspect;

import ai.octryx.capisco.audit.annotation.LogAccess;
import ai.octryx.capisco.audit.model.AccessLogEntry;
import ai.octryx.capisco.audit.service.AccessLogService;
import jakarta.servlet.http.HttpServletRequest;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Pointcut;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Logs controller calls and {@link LogAccess} methods to the access log when auditing is enabled. */
@Aspect
@Component
public class AccessLogAspect {

    @Value("${app.audit.enabled:false}")
    private boolean auditEnabled;

    private final AccessLogService accessLogService;

    @Autowired
    public AccessLogAspect(AccessLogService accessLogService) {
        this.accessLogService = accessLogService;
    }

    @Pointcut("within(ai.octryx.capisco.*.controller..*) || " +
              "within(ai.octryx.capisco.*.rest..*) || " +
              "within(ai.octryx.capisco.*Controller)")
    public void controllerPointcut() {
    }

    @Pointcut("@annotation(ai.octryx.capisco.audit.annotation.LogAccess)")
    public void auditableAnnotationPointcut() {
    }

    @Around("controllerPointcut()")
    public Object auditControllerMethod(ProceedingJoinPoint joinPoint) throws Throwable {
        if (!auditEnabled) {
            return joinPoint.proceed();
        }
        long start = System.currentTimeMillis();
        String sessionId = getOrCreateSessionId();
        String username = getCurrentUsername();

        ServletRequestAttributes attributes =
            (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        String endpoint = "";
        String method = "";
        String ipAddress = "";
        String userAgent = "";
        if (attributes != null) {
            HttpServletRequest request = attributes.getRequest();
            endpoint = request.getRequestURI();
            method = request.getMethod();
            ipAddress = ai.octryx.capisco.auth.ClientIp.of(request);
            userAgent = request.getHeader("User-Agent");
        }
        String action = joinPoint.getSignature().getName().toUpperCase();
        String params = Arrays.toString(joinPoint.getArgs());
        if (params.length() > 1000) {
            params = params.substring(0, 997) + "...";
        }

        try {
            Object result = joinPoint.proceed();
            long executionTime = System.currentTimeMillis() - start;
            AccessLogEntry accessLog = accessLogService.createAccessLogEntry(sessionId, username, action,
                    endpoint, method, ipAddress, userAgent, params,
                    "Method executed successfully in " + executionTime + "ms");
            if (accessLog != null) {
                accessLog.setExecutionTimeMs(executionTime);
                accessLog.setResponseStatus("SUCCESS");
            }
            return result;
        } catch (Throwable e) {
            long executionTime = System.currentTimeMillis() - start;
            AccessLogEntry accessLog = accessLogService.createAccessLogEntry(sessionId, username, action,
                    endpoint, method, ipAddress, userAgent, params,
                    "Method execution failed: " + e.getMessage());
            if (accessLog != null) {
                accessLog.setExecutionTimeMs(executionTime);
                accessLog.setResponseStatus("ERROR: " + e.getClass().getSimpleName());
            }
            throw e;
        }
    }

    @Around("auditableAnnotationPointcut()")
    public Object auditAnnotatedMethod(ProceedingJoinPoint joinPoint) throws Throwable {
        if (!auditEnabled) {
            return joinPoint.proceed();
        }
        MethodSignature methodSignature = (MethodSignature) joinPoint.getSignature();
        LogAccess auditableAnnotation = methodSignature.getMethod().getAnnotation(LogAccess.class);
        String action = auditableAnnotation.action();
        if (action.isEmpty()) {
            action = methodSignature.getName().toUpperCase();
        }
        String sessionId = getOrCreateSessionId();
        String username = getCurrentUsername();
        String endpoint = "";
        String method = "METHOD";
        String params = describeArguments(methodSignature.getParameterNames(), joinPoint.getArgs());
        String details = auditableAnnotation.details();

        try {
            long start = System.currentTimeMillis();
            Object result = joinPoint.proceed();
            long executionTime = System.currentTimeMillis() - start;
            AccessLogEntry accessLog = accessLogService.createAccessLogEntry(sessionId, username, action,
                    endpoint, method, null, null, params,
                    details.isEmpty() ? "Method executed successfully" : details);
            if (accessLog != null) {
                accessLog.setExecutionTimeMs(executionTime);
                accessLog.setResponseStatus("SUCCESS");
            }
            return result;
        } catch (Throwable e) {
            accessLogService.createAccessLogEntry(sessionId, username, action, endpoint, method,
                    null, null, params, "Method execution failed: " + e.getMessage());
            throw e;
        }
    }

    /** Named arguments, leaving out anything that mentions a password. */
    private static String describeArguments(String[] names, Object[] values) {
        if (names == null || values == null || names.length != values.length) {
            return Arrays.toString(values);
        }
        Map<String, Object> params = new HashMap<>();
        for (int i = 0; i < names.length; i++) {
            if (values[i] != null && !values[i].toString().contains("password")) {
                params.put(names[i], values[i]);
            }
        }
        return params.toString();
    }

    private String getCurrentUsername() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            return "anonymous";
        }
        return authentication.getName();
    }

    private String getOrCreateSessionId() {
        ServletRequestAttributes attributes =
            (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (attributes != null) {
            HttpServletRequest request = attributes.getRequest();
            if (request.getSession(false) != null) {
                return request.getSession(false).getId();
            }
        }
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
