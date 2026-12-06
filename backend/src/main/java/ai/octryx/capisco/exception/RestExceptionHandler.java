package ai.octryx.capisco.exception;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.util.HashMap;
import java.util.Map;

@ControllerAdvice
public class RestExceptionHandler extends ResponseEntityExceptionHandler {

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {

        Map<String, String> errors = new HashMap<>();
        ex.getBindingResult().getAllErrors().forEach((error) -> {
            String fieldName = ((FieldError) error).getField();
            String errorMessage = error.getDefaultMessage();
            errors.put(fieldName, errorMessage);
        });

        // Create a structured error response body
        Map<String, Object> body = new HashMap<>();
        body.put("status", HttpStatus.BAD_REQUEST.value());
        body.put("error", "Validation Failed");
        body.put("messages", errors); // Map of field -> error message

        // Return 400 Bad Request
        return new ResponseEntity<>(body, HttpStatus.BAD_REQUEST);
    }

    // Optional: Add handlers for other specific exceptions if needed
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Object> handleIllegalArgumentException(IllegalArgumentException ex, WebRequest request) {
        Map<String, Object> body = new HashMap<>();
        body.put("status", HttpStatus.BAD_REQUEST.value());
        body.put("error", "Bad Request");
        body.put("message", ex.getMessage()); // Use the message from the exception
        if (ex instanceof ai.octryx.capisco.workspace.ownership.WorkspaceRuleViolation rule) {
            body.put("code", rule.code());
        }

        return new ResponseEntity<>(body, HttpStatus.BAD_REQUEST);
    }

    /**
     * Missing permission -> 403 with a JSON body.
     * Without this handler the security filter chain returns an empty 403 that
     * clients cannot interpret.
     */
    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<Object> handleAccessDenied(
            org.springframework.security.access.AccessDeniedException ex, WebRequest request) {
        Map<String, Object> body = new HashMap<>();
        body.put("status", HttpStatus.FORBIDDEN.value());
        body.put("error", "Forbidden");
        body.put("message", ex.getMessage());
        // If the user has no tenant, the i18n key travels with it: the server
        // text is technical, and the user interface should be able to show its
        // own translated sentence.
        if (ex instanceof ai.octryx.capisco.tenant.NoTenantException none) {
            body.put("code", none.getKey());
        }
        // The same for the write path: "writing into a foreign tenant" is
        // something the user should read in their language, not as server text.
        if (ex instanceof ai.octryx.capisco.tenant.ForeignTenantException foreignTenant) {
            body.put("code", foreignTenant.getKey());
        }
        // And for the table that has no TenantBindingKind configured: that is a
        // maintenance gap, not an access attempt - the user interface should be
        // able to say what to do instead of showing "Forbidden".
        if (ex instanceof ai.octryx.capisco.tenant.UnresolvedTenantBindingException pending) {
            body.put("code", pending.getKey());
        }

        return new ResponseEntity<>(body, HttpStatus.FORBIDDEN);
    }

    /**
     * State conflict (an approval request already decided, for instance) -> 409,
     * so that clients can tell it apart from validation errors.
     */
    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Object> handleIllegalState(IllegalStateException ex, WebRequest request) {
        Map<String, Object> body = new HashMap<>();
        body.put("status", HttpStatus.CONFLICT.value());
        body.put("error", "Conflict");
        body.put("message", ex.getMessage());

        return new ResponseEntity<>(body, HttpStatus.CONFLICT);
    }

    // Add more handlers as needed...
}
