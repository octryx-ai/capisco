package ai.octryx.capisco.workflow.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.regex.Pattern;

/** Runs validation nodes: checks records against field rules and splits them into valid and invalid. */
@Service
public class ValidationNodeService {
    private static final Logger logger = LoggerFactory.getLogger(ValidationNodeService.class);

    /** Configuration: validationRules [{field, ruleType, value, message}], source, outputValid, outputInvalid. */
    public Map<String, Object> evaluate(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> out = new HashMap<>();
        try {
            List<Map<String,Object>> rules = toMapList(configuration.get("validationRules"));
            // An explicit source keeps an unrelated input called "data" from switching the checked rows.
            boolean explicitSource = configuration.containsKey("source");
            Object dataObj =
                    explicitSource
                            ? WorkflowValueResolver.resolve(
                                    configuration.get("source"),
                                    variables == null ? Map.of() : variables)
                            : variables != null ? variables.getOrDefault("data", variables) : null;
            if (explicitSource && !(dataObj instanceof Map<?, ?>) && !(dataObj instanceof List<?>)) {
                throw new IllegalArgumentException(
                        "The configured validation source must resolve to an object or a list.");
            }
            List<Map<String,Object>> data = toRowList(dataObj);
            boolean outputValid = !Boolean.FALSE.equals(configuration.get("outputValid"));
            boolean outputInvalid = !Boolean.FALSE.equals(configuration.get("outputInvalid"));

            List<Map<String,Object>> valid = new ArrayList<>();
            List<Map<String,Object>> invalid = new ArrayList<>();

            // Checked against the run variables, only the verdict is returned: the variables contain this result too.
            boolean againstVariables = data.isEmpty() && dataObj == variables;

            if (data.isEmpty()) {
                if (dataObj instanceof Map) {
                    Map<String,Object> rec = (Map<String, Object>) dataObj;
                    List<String> errors = validateRecord(rec, rules, variables);
                    if (againstVariables) {
                        if (errors.isEmpty()) valid.add(Map.of("ok", true));
                        else invalid.add(Map.of("errors", errors));
                    } else if (errors.isEmpty()) {
                        valid.add(rec);
                    } else {
                        invalid.add(withErrors(rec, errors));
                    }
                }
            } else {
                for (Map<String,Object> rec : data) {
                    List<String> errors = validateRecord(rec, rules, variables);
                    if (errors.isEmpty()) valid.add(rec); else invalid.add(withErrors(rec, errors));
                }
            }

            out.put("success", true);
            out.put("validCount", valid.size());
            out.put("invalidCount", invalid.size());
            if (outputValid) out.put("valid", valid);
            if (outputInvalid) out.put("invalid", invalid);
            List<String> messages = new ArrayList<>();
            for (Map<String,Object> rec : invalid) {
                Object e = rec.get("errors");
                if (e instanceof List<?> l) for (Object m : l) messages.add(String.valueOf(m));
            }
            out.put("messages", messages);
            return out;
        } catch (Exception e) {
            logger.error("Validation evaluation failed: {}", e.getMessage());
            out.put("success", false);
            out.put("error", e.getMessage());
            return out;
        }
    }

    /**
     * A plain name is a record field; a path is always walked (record first, then variables), never read as one key.
     * Otherwise an input literally named like a path could answer for it and pass a check.
     */
    static Object value(Map<String, Object> rec, String field, Map<String, Object> variables) {
        boolean placeholder = field.startsWith("${");
        if (!placeholder && !field.contains(".")) {
            return rec == null ? null : rec.get(field);
        }
        Object v = null;
        if (!placeholder && rec != null && rec != variables) {
            v = WorkflowValueResolver.value(rec, field);
        }
        if (v == null && variables != null) {
            v = WorkflowValueResolver.resolve(placeholder ? field : "${" + field + "}", variables);
        }
        return v;
    }

    private List<String> validateRecord(Map<String,Object> rec, List<Map<String,Object>> rules,
                                        Map<String,Object> variables) {
        List<String> errors = new ArrayList<>();
        for (Map<String,Object> r : rules) {
            String field = String.valueOf(r.getOrDefault("field", ""));
            String type = String.valueOf(r.getOrDefault("ruleType", "required"));
            String value = r.get("value") != null ? String.valueOf(r.get("value")) : null;
            String message =
                    r.get("message") != null
                            ? String.valueOf(r.get("message"))
                            : ("Invalid " + field);
            if (variables != null) {
                message = WorkflowValueResolver.interpolate(message, variables);
            }
            Object v = value(rec, field, variables);
            boolean ok = true;
            switch (type) {
                case "required":
                    ok = v != null && !(v instanceof String && ((String)v).isBlank()); break;
                case "format":
                    if ("email".equalsIgnoreCase(value))
                        ok =
                                v != null
                                        && String.valueOf(v)
                                                .matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
                    else ok = true;
                    break;
                // A check that cannot be made (missing value, broken rule) fails.
                case "range":
                    try {
                        String[] parts = value.split(",");
                        double min = Double.parseDouble(parts[0]);
                        double max = Double.parseDouble(parts[1]);
                        double d =
                                v instanceof Number
                                        ? ((Number) v).doubleValue()
                                        : Double.parseDouble(String.valueOf(v).trim());
                        ok = !Double.isNaN(d) && d >= min && d <= max;
                    } catch (Exception ignore) {
                        ok = false;
                    }
                    break;
                case "length":
                    try {
                        String[] parts = value.split(",");
                        int min = Integer.parseInt(parts[0]);
                        int max = Integer.parseInt(parts[1]);
                        int len = v != null ? String.valueOf(v).length() : 0;
                        ok = len >= min && len <= max;
                    } catch (Exception ignore) {
                        ok = false;
                    }
                    break;
                case "pattern":
                    try { ok = v!=null && Pattern.compile(value).matcher(String.valueOf(v)).find(); } catch (Exception ignore) { ok=false; }
                    break;
                case "custom": default: ok = true; break;
            }
            if (!ok) errors.add(message);
        }
        return errors;
    }

    private Map<String,Object> withErrors(Map<String,Object> rec, List<String> errors) {
        Map<String,Object> m = new LinkedHashMap<>(rec);
        m.put("errors", errors);
        return m;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String,Object>> toMapList(Object o) {
        if (o instanceof List) return (List<Map<String, Object>>) o;
        return Collections.emptyList();
    }

    private List<Map<String,Object>> toRowList(Object o) {
        if (o instanceof List) {
            @SuppressWarnings("unchecked") List<Object> l = (List<Object>) o;
            List<Map<String,Object>> res = new ArrayList<>();
            for (Object r : l) if (r instanceof Map) res.add((Map<String, Object>) r);
            return res;
        }
        return Collections.emptyList();
    }
}
