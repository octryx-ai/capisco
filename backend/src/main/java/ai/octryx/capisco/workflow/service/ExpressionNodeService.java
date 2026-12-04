package ai.octryx.capisco.workflow.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;

/** Runs expression nodes: resolves a placeholder template and returns the result, numeric when it looks like one. */
@Service
public class ExpressionNodeService {

    private static final Logger logger = LoggerFactory.getLogger(ExpressionNodeService.class);

    public Map<String, Object> evaluate(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> result = new HashMap<>();
        try {
            Map<String, Object> vars = variables != null ? variables : Map.of();
            String expr = String.valueOf(configuration.getOrDefault("expression", ""));

            // "expressionFrom" reads the template itself from the data, so rules can vary per record.
            String templatePath = configuration.get("expressionFrom") != null
                    ? String.valueOf(configuration.get("expressionFrom")) : null;
            if (templatePath != null && !templatePath.isBlank()) {
                Object template = WorkflowValueResolver.value(vars, templatePath);
                if (template == null || String.valueOf(template).isBlank()) {
                    result.put("success", false);
                    result.put("error", "No expression found at '" + templatePath + "'");
                    return result;
                }
                expr = String.valueOf(template);
            }

            if (expr.isBlank()) {
                result.put("success", false);
                result.put("error", "Expression is empty");
                return result;
            }
            String resolved = WorkflowValueResolver.interpolate(expr, vars);

            // A placeholder left standing is an error; passed on it would end up as text in written data.
            if (resolved != null && resolved.contains("${")) {
                result.put("success", false);
                result.put("error", "Expression could not be resolved: " + resolved);
                return result;
            }

            // "asText" keeps digit identifiers (postcodes, account numbers) from losing leading zeros.
            Object out = resolved;
            boolean plainText = Boolean.TRUE.equals(configuration.get("asText"))
                    || "true".equalsIgnoreCase(String.valueOf(configuration.get("asText")));
            if (!plainText && resolved.matches("^-?\\d+(?:\\.\\d+)?$")) {
                out = resolved.contains(".") ? Double.parseDouble(resolved) : Long.parseLong(resolved);
            }
            result.put("success", true);
            result.put("result", out);
            return result;
        } catch (Exception e) {
            logger.error("Expression evaluation failed: {}", e.getMessage());
            result.put("success", false);
            result.put("error", e.getMessage());
            return result;
        }
    }
}

