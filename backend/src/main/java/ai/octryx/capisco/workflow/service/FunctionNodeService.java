package ai.octryx.capisco.workflow.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class FunctionNodeService {
    private static final Logger logger = LoggerFactory.getLogger(FunctionNodeService.class);

    /**
     * configuration: { operation, inputVar, pattern?, replacement?, resultVar? }
     * variables: inputVar is looked up; result returned under 'result' and resultVar if provided
     */
    public Map<String, Object> evaluate(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> out = new HashMap<>();
        try {
            String op = String.valueOf(configuration.getOrDefault("operation", "")).toUpperCase(Locale.ROOT);
            String inputVar = String.valueOf(configuration.getOrDefault("inputVar", ""));
            String pattern = configuration.get("pattern") != null ? String.valueOf(configuration.get("pattern")) : null;
            String replacement = configuration.get("replacement") != null ? String.valueOf(configuration.get("replacement")) : "";
            String resultVar = configuration.get("resultVar") instanceof String ? (String) configuration.get("resultVar") : null;

            Object v = variables != null ? variables.get(inputVar) : null;
            String s = v != null ? String.valueOf(v) : "";
            String res;
            switch (op) {
                case "TO_UPPER": res = s.toUpperCase(Locale.ROOT); break;
                case "TO_LOWER": res = s.toLowerCase(Locale.ROOT); break;
                case "TRIM": res = s.trim(); break;
                case "REGEX_REPLACE":
                    res = pattern != null ? s.replaceAll(pattern, replacement) : s; break;
                case "REPLACE":
                    res = pattern != null ? s.replace(pattern, replacement) : s; break;
                default:
                    res = s; break;
            }
            out.put("success", true);
            out.put("result", res);
            if (resultVar != null && !resultVar.isBlank()) out.put(resultVar, res);
            return out;
        } catch (Exception e) {
            logger.error("Function evaluation failed: {}", e.getMessage());
            out.put("success", false);
            out.put("error", e.getMessage());
            return out;
        }
    }
}

