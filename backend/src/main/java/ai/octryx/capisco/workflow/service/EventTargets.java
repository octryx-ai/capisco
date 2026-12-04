package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Resolves an event's message template and its target users or roles from the node configuration. */
final class EventTargets {

    private static final Logger logger = LoggerFactory.getLogger(EventTargets.class);
    private static final Pattern VARIABLE = Pattern.compile("\\$\\{([^}]+)\\}");

    private EventTargets() {
    }

    static String resolveMessageTemplate(String template, Map<String, Object> context) {
        if (template == null || template.isEmpty()) {
            return "Workflow notification";
        }
        String result = template;
        Matcher matcher = VARIABLE.matcher(template);
        while (matcher.find()) {
            Object value = nestedValue(context, matcher.group(1));
            if (value != null) {
                result = result.replace(matcher.group(0), value.toString());
            }
        }
        return result;
    }

    /** CUSTOM scope resolves its expression to a comma-separated list of usernames, emails or phone numbers. */
    @SuppressWarnings("unchecked")
    static void resolve(WorkflowEvent event, Map<String, Object> configuration, Map<String, Object> contextData,
                        ObjectMapper objectMapper) {
        try {
            switch (event.getScope()) {
                case USER -> {
                    List<String> targetUsers = (List<String>) configuration.get("targetUsers");
                    if (targetUsers != null && !targetUsers.isEmpty()) {
                        List<String> resolvedUsers = targetUsers.stream()
                                .map(user -> user.startsWith("${") ? resolveVariableValue(user, contextData) : user)
                                .filter(Objects::nonNull)
                                .toList();
                        event.setTargetUsers(objectMapper.writeValueAsString(resolvedUsers));
                    }
                }
                case ROLE -> {
                    List<String> targetRoles = (List<String>) configuration.get("targetRoles");
                    if (targetRoles != null && !targetRoles.isEmpty()) {
                        event.setTargetRoles(objectMapper.writeValueAsString(targetRoles));
                    }
                }
                case TENANT -> { }
                case CUSTOM -> {
                    String customExpression = (String) configuration.get("customExpression");
                    if (customExpression == null || customExpression.isBlank()) {
                        logger.warn("Custom event scope without customExpression - no targets resolved");
                        return;
                    }
                    List<String> targets = Arrays.stream(resolveMessageTemplate(customExpression, contextData).split(","))
                            .map(String::trim)
                            .filter(s -> !s.isEmpty())
                            .toList();
                    if (!targets.isEmpty()) {
                        event.setTargetUsers(objectMapper.writeValueAsString(targets));
                    } else {
                        logger.warn("Custom event targeting expression '{}' resolved to no targets", customExpression);
                    }
                }
            }
        } catch (Exception e) {
            logger.error("Error resolving event targets: {}", e.getMessage(), e);
        }
    }

    private static String resolveVariableValue(String variable, Map<String, Object> context) {
        if (variable.startsWith("${") && variable.endsWith("}")) {
            Object value = nestedValue(context, variable.substring(2, variable.length() - 1));
            return value != null ? value.toString() : null;
        }
        return variable;
    }

    @SuppressWarnings("unchecked")
    private static Object nestedValue(Map<String, Object> context, String path) {
        Object current = context;
        for (String part : path.split("\\.")) {
            if (current instanceof Map) {
                current = ((Map<String, Object>) current).get(part);
            } else {
                return null;
            }
        }
        return current;
    }
}
