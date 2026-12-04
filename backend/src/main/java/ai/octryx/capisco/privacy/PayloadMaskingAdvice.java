package ai.octryx.capisco.privacy;

import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

import java.util.List;
import java.util.Map;

/**
 * Masks answers whose payload no longer comes from a statement (workflow runs, approvals, stored results, ...) by key name.
 * A payload that cannot be read as JSON becomes a "masked" placeholder instead of passing raw.
 */
@ControllerAdvice
public class PayloadMaskingAdvice implements ResponseBodyAdvice<Object> {

    /** GET and POST answers under these paths carry payloads. */
    static final List<String> PATHS = List.of(
            "/api/workflows/*/test", "/api/workflows/*/test-draft", "/api/workflows/*/test/*",
            "/api/workflows/*/execute",
            "/api/workflow/executions", "/api/workflow/executions/**",
            "/api/workflow-monitor/runs/*", "/api/workflow-monitor/runs/*/retry",
            "/api/workflow/node-test",
            "/api/workflow/approvals/**",
            "/api/workflow-instances", "/api/workflow-events/waiting",
            "/api/page-actions/*/execute",
            "/api/datasources/*/kv/read");

    private static final AntPathMatcher MATCHER = new AntPathMatcher();

    private final PersonalDataMasking masking;
    private final PiiClassifications classifications;
    /** The HTTP layer's mapper (Jackson 3): the masked answer must be written exactly like the original. */
    private final tools.jackson.databind.json.JsonMapper http;

    public PayloadMaskingAdvice(PersonalDataMasking masking, PiiClassifications classifications,
                                tools.jackson.databind.json.JsonMapper http) {
        this.masking = masking;
        this.classifications = classifications;
        this.http = http;
    }

    static boolean covers(String path) {
        if (path == null) {
            return false;
        }
        for (String p : PATHS) {
            if (MATCHER.match(p, path)) {
                return true;
            }
        }
        return false;
    }

    @Override
    public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
        return true;
    }

    @Override
    public Object beforeBodyWrite(Object body, MethodParameter returnType, MediaType contentType,
                                  Class<? extends HttpMessageConverter<?>> converterType, ServerHttpRequest request,
                                  ServerHttpResponse response) {
        if (body == null || !covers(path(request)) || contentType == null
                || !(MediaType.APPLICATION_JSON.isCompatibleWith(contentType) || contentType.getSubtype().endsWith("+json"))) {
            return body;
        }
        if (classifications.maskedNames().isEmpty() || !masking.active()) {
            return body;
        }
        try {
            if (body instanceof CharSequence text) {
                return masking.maskJson(text.toString()); // written by the String converter, stays a String
            }
            return http.readTree(masking.maskJson(http.writeValueAsString(body)));
        } catch (RuntimeException e) {
            return Map.of("masked", true, "error", "privacy.masking.unavailable",
                    "message", "This answer cannot be shown while personal data is masked.");
        }
    }

    private static String path(ServerHttpRequest request) {
        String path = request.getURI().getPath();
        String context = request instanceof org.springframework.http.server.ServletServerHttpRequest s
                ? s.getServletRequest().getContextPath() : "";
        return context != null && !context.isEmpty() && path.startsWith(context) ? path.substring(context.length()) : path;
    }
}
