package ai.octryx.capisco.workflow.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/** Runs decision table nodes: the first matching rule (by priority) assigns the outputs. */
@Service
public class DecisionTableNodeService {

    private static final Logger logger = LoggerFactory.getLogger(DecisionTableNodeService.class);

    /**
     * Rules either map input ids to cells ({@code conditions} object, inputs with variable and operator) or hold
     * condition strings such as {@code ${amount} > 100}; an empty condition is a wildcard.
     */
    public Map<String, Object> evaluate(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> out = new HashMap<>();
        try {
            if (configuration == null) {
                return Map.of("success", false, "error", "Missing configuration");
            }
            List<Map<String, Object>> inputs = castListOfMap(configuration.get("inputs"));
            List<Map<String, Object>> outputs = castListOfMap(configuration.get("outputs"));
            List<Map<String, Object>> rules = castListOfMap(configuration.get("rules"));
            if (rules == null || rules.isEmpty()) {
                return Map.of("success", false, "error", "No rules configured");
            }
            int matchedIndex = -1;
            String matchedRuleId = null;
            Map<String, Object> assigned = new LinkedHashMap<>();

            boolean hasIdInputs = inputs != null && inputs.stream().anyMatch(m -> m.get("id") != null);
            boolean mapConditions = rules.stream().anyMatch(r -> !(r.get("conditions") instanceof List));

            List<Map<String, Object>> orderedRules = new ArrayList<>(rules);
            orderedRules.sort((a,b) -> {
                Object pa = a.get("priority");
                Object pb = b.get("priority");
                if (pa instanceof Number && pb instanceof Number) {
                    return Long.compare(((Number) pa).longValue(), ((Number) pb).longValue());
                }
                return 0;
            });

            if (hasIdInputs && mapConditions) {
                Map<String, Map<String,Object>> inputById = new HashMap<>();
                for (Map<String,Object> in : inputs) {
                    Object id = in.get("id");
                    if (id != null) inputById.put(String.valueOf(id), in);
                }

                for (int i = 0; i < orderedRules.size(); i++) {
                    Map<String, Object> rule = orderedRules.get(i);
                    if (Boolean.FALSE.equals(rule.get("enabled"))) continue;
                    @SuppressWarnings("unchecked") Map<String, Object> conds = (Map<String, Object>) rule.getOrDefault("conditions", Map.of());
                    boolean matched = true;
                    for (Map.Entry<String, Object> e : conds.entrySet()) {
                        String inputId = e.getKey();
                        String condVal = Objects.toString(e.getValue(), "");
                        Map<String, Object> inp = inputById.get(inputId);
                        if (inp == null) continue;
                        String variable = Objects.toString(inp.getOrDefault("variable", ""), "").trim();
                        String operator = Objects.toString(inp.getOrDefault("operator", "EQUALS"), "EQUALS").toUpperCase(Locale.ROOT);
                        if (variable.isEmpty()) {
                            String resolved = interpolate(condVal, variables);
                            if (!DecisionTableConditions.evaluateCondition(resolved)) { matched = false; break; }
                        } else {
                            // Dotted paths reach into earlier results, e.g. a previous table's outputs.
                            Object left = variables != null ? variables.get(variable) : null;
                            if (left == null && variable.contains(".")) {
                                left = WorkflowValueResolver.value(variables, variable);
                            }
                            if (!DecisionTableConditions.compareByOperator(left, operator, condVal)) { matched = false; break; }
                        }
                    }
                    if (matched) {
                        matchedIndex = i;
                        matchedRuleId = Objects.toString(rule.get("id"), null);
                        @SuppressWarnings("unchecked") Map<String, Object> acts = (Map<String, Object>) rule.getOrDefault("actions", Map.of());
                        if (outputs != null) {
                            for (Map<String, Object> outDef : outputs) {
                                String outId = Objects.toString(outDef.get("id"), null);
                                Object v = outId != null ? acts.get(outId) : null;
                                String key = Objects.toString(outDef.get("name"), null);
                                if (key == null || key.isBlank()) key = "out";
                                Object value = (v instanceof String) ? interpolate((String) v, variables) : v;
                                assigned.put(key, value);
                                Object varName = outDef.get("variable");
                                if (varName instanceof String && !((String) varName).isBlank()) {
                                    assigned.put((String) varName, value);
                                }
                            }
                        }
                        break;
                    }
                }
            } else {
                // Older format: condition and output arrays.
                for (int i = 0; i < rules.size(); i++) {
                    Map<String, Object> rule = rules.get(i);
                    List<Object> conds = castList(rule.get("conditions"));
                    if (conds == null) conds = Collections.emptyList();
                    boolean matched = true;
                    for (Object condObj : conds) {
                        String cond = String.valueOf(Objects.toString(condObj, "")).trim();
                        if (cond.isEmpty()) continue;
                        String resolved = interpolate(cond, variables);
                        if (!DecisionTableConditions.evaluateCondition(resolved)) { matched = false; break; }
                    }
                    if (matched) {
                        matchedIndex = i;
                        List<Object> outs = castList(rule.get("outputs"));
                        if (outs == null) outs = Collections.emptyList();
                        for (int j = 0; j < outs.size(); j++) {
                            String key = null;
                            if (outputs != null && j < outputs.size()) {
                                Object name = outputs.get(j).get("name");
                                key = name != null ? String.valueOf(name) : ("out" + (j+1));
                            } else {
                                key = "out" + (j+1);
                            }
                            Object value = outs.get(j);
                            if (value instanceof String) value = interpolate((String) value, variables);
                            assigned.put(key, value);
                        }
                        break;
                    }
                }
            }
            out.put("success", true);
            out.put("matchedRule", matchedIndex);
            if (matchedRuleId != null) out.put("matchedRuleId", matchedRuleId);
            out.put("outputs", assigned);
            if (configuration.containsKey("outputVar") && configuration.get("outputVar") instanceof String) {
                out.put((String) configuration.get("outputVar"), assigned);
            }
            return out;
        } catch (Exception e) {
            logger.error("Decision table evaluation failed: {}", e.getMessage());
            return Map.of("success", false, "error", e.getMessage());
        }
    }

    private String interpolate(String template, Map<String, Object> variables) {
        return WorkflowValueResolver.interpolate(template, variables);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> castListOfMap(Object o) {
        if (o instanceof List) return (List<Map<String, Object>>) o;
        return null;
    }
    @SuppressWarnings("unchecked")
    private List<Object> castList(Object o) {
        if (o instanceof List) return (List<Object>) o;
        return null;
    }
}
