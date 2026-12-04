package ai.octryx.capisco.audit.annotation;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Annotation to mark methods that should be audited.
 * Can be applied to methods to track their execution for audit purposes.
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface LogAccess {
    
    /**
     * Action name to record in the audit log.
     * If not specified, the method name will be used.
     */
    String action() default "";
    
    /**
     * Additional details to include in the audit log.
     */
    String details() default "";
}