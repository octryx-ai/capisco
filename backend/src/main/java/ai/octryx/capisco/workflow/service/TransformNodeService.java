package ai.octryx.capisco.workflow.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class TransformNodeService {
    private static final Logger logger = LoggerFactory.getLogger(TransformNodeService.class);

    public Map<String, Object> evaluate(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> out = new HashMap<>();
        try {
            String inputVar =
                    configuration.get("inputVar") != null
                            ? String.valueOf(configuration.get("inputVar"))
                            : "data";
            String outputVar =
                    configuration.get("outputVar") instanceof String
                            ? (String) configuration.get("outputVar")
                            : null;
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> transformations =
                    configuration.get("transformations") instanceof List
                            ? (List<Map<String, Object>>) configuration.get("transformations")
                            : List.of();
            Object input =
                    variables != null
                            ? variables.getOrDefault(inputVar, variables.get("data"))
                            : null;

            Object result;
            if (input instanceof List) {
                List<Map<String,Object>> rows = toRowList(input);
                // Separate filters from other transformations
                List<Map<String,Object>> filters = new ArrayList<>();
                List<Map<String,Object>> others = new ArrayList<>();
                for (Map<String,Object> t : transformations) {
                    String type = String.valueOf(t.getOrDefault("type", ""));
                    if ("filter".equalsIgnoreCase(type)) filters.add(t); else others.add(t);
                }

                List<Map<String,Object>> outRows = new ArrayList<>();
                for (Map<String,Object> rec : rows) {
                    Map<String,Object> copy = deepCopy(rec);
                    // Apply filters: if any filter returns false, skip record
                    boolean pass = true;
                    for (Map<String,Object> f : filters) {
                        String cond = s(f.get("condition"));
                        if (cond.isEmpty()) continue; // empty = wildcard
                        String resolved = interpolate(cond, copy);
                        if (!evaluateCondition(resolved)) { pass = false; break; }
                    }
                    if (!pass) continue;
                    applyTransforms(copy, others);
                    outRows.add(copy);
                }
                result = outRows;
            } else if (input instanceof Map) {
                Map<String,Object> copy = deepCopy((Map<String, Object>) input);
                // Apply filters on single record
                boolean pass = true;
                for (Map<String,Object> t : transformations) {
                    String type = String.valueOf(t.getOrDefault("type", ""));
                    if ("filter".equalsIgnoreCase(type)) {
                        String cond = s(t.get("condition"));
                        if (!cond.isEmpty()) {
                            String resolved = interpolate(cond, copy);
                            if (!evaluateCondition(resolved)) { pass = false; break; }
                        }
                    }
                }
                if (pass) {
                    applyTransforms(copy, transformations);
                    result = copy;
                } else {
                    result = null; // filtered out
                }
            } else {
                result = input; // pass-through
            }

            out.put("success", true);
            out.put("data", result);
            if (outputVar != null && !outputVar.isBlank()) out.put(outputVar, result);
            return out;
        } catch (Exception e) {
            logger.error("Transform evaluation failed: {}", e.getMessage());
            out.put("success", false);
            out.put("error", e.getMessage());
            return out;
        }
    }

    private void applyTransforms(Map<String,Object> rec, List<Map<String,Object>> transformations) {
        for (Map<String,Object> t : transformations) {
            String type = String.valueOf(t.getOrDefault("type", "rename"));
            switch (type) {
                case "rename":
                    String from = s(t.get("from")); String to = s(t.get("to"));
                    if (!from.isEmpty() && !to.isEmpty()) { Object v = rec.remove(from); rec.put(to, v); }
                    break;
                case "remove":
                    String f = s(t.get("field")); if (!f.isEmpty()) rec.remove(f);
                    break;
                case "extract":
                    String source = s(t.get("source")); String target = s(t.get("target"));
                    if (!source.isEmpty() && !target.isEmpty()) { Object v = deepGet(rec, source); deepSet(rec, target, v); }
                    break;
                case "filter":
                    // No-op at record level; filtering applies when processing arrays; handled outside if needed
                    break;
                case "format":
                    String field = s(t.get("field")); String fmt = s(t.get("format"));
                    if (!field.isEmpty() && rec.containsKey(field)) {
                        Object val = rec.get(field);
                        if (val != null) {
                            String sv = String.valueOf(val);
                            if ("upper".equalsIgnoreCase(fmt)) rec.put(field, sv.toUpperCase());
                            else if ("lower".equalsIgnoreCase(fmt)) rec.put(field, sv.toLowerCase());
                            else if ("trim".equalsIgnoreCase(fmt)) rec.put(field, sv.trim());
                        }
                    }
                    break;
                case "compute":
                    String targetKey = s(t.get("target")); String expr = s(t.get("expression"));
                    if (!targetKey.isEmpty()) {
                        String resolved = interpolate(expr, rec);
                        rec.put(targetKey, resolved);
                    }
                    break;
                default:
                    break;
            }
        }
    }

    private String interpolate(String template, Map<String,Object> context) {
        if (template == null) return "";
        String out = template;
        for (Map.Entry<String,Object> e : context.entrySet()) {
            String key = e.getKey(); Object val = e.getValue();
            out =
                    out.replaceAll(
                            "\\$\\{" + java.util.regex.Pattern.quote(key) + "\\}",
                            java.util.regex.Matcher.quoteReplacement(
                                    val != null ? String.valueOf(val) : ""));
        }
        return out;
    }

    private boolean evaluateCondition(String expr) {
        if (expr == null || expr.isBlank()) return true;
        String e = expr.trim();
        if ("true".equalsIgnoreCase(e)) return true;
        if ("false".equalsIgnoreCase(e)) return false;
        try {
            if (e.contains("==")) {
                String[] parts = e.split("==", 2);
                return normalize(parts[0]).equals(normalize(parts[1]));
            }
            if (e.contains("!=")) {
                String[] parts = e.split("!=", 2);
                return !normalize(parts[0]).equals(normalize(parts[1]));
            }
            if (e.contains(">=")) {
                String[] p = e.split(">=", 2);
                return toDouble(p[0]) >= toDouble(p[1]);
            }
            if (e.contains("<=")) {
                String[] p = e.split("<=", 2);
                return toDouble(p[0]) <= toDouble(p[1]);
            }
            if (e.contains(">")) {
                String[] p = e.split(">", 2);
                return toDouble(p[0]) > toDouble(p[1]);
            }
            if (e.contains("<")) {
                String[] p = e.split("<", 2);
                return toDouble(p[0]) < toDouble(p[1]);
            }
            return !e.isBlank();
        } catch (Exception ex) {
            return false;
        }
    }

    private String normalize(String s) {
        String t = s.trim();
        if ((t.startsWith("\"") && t.endsWith("\"")) || (t.startsWith("'") && t.endsWith("'"))) {
            return t.substring(1, t.length()-1);
        }
        return t;
    }

    private double toDouble(String s) {
        String t = normalize(s);
        return Double.parseDouble(t);
    }

    private Object deepGet(Map<String,Object> obj, String path) {
        String[] parts = path.split("\\."); Object cur = obj;
        for (String p : parts) {
            if (!(cur instanceof Map)) return null;
            cur = ((Map<?,?>)cur).get(p);
        }
        return cur;
    }

    @SuppressWarnings("unchecked")
    private void deepSet(Map<String,Object> obj, String path, Object value) {
        String[] parts = path.split("\\."); Map<String,Object> cur = obj;
        for (int i=0;i<parts.length-1;i++) {
            String p = parts[i];
            Object nxt = cur.get(p);
            if (!(nxt instanceof Map)) { nxt = new LinkedHashMap<String,Object>(); cur.put(p, nxt); }
            cur = (Map<String, Object>) nxt;
        }
        cur.put(parts[parts.length-1], value);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String,Object>> toRowList(Object o) {
        if (o instanceof List) {
            List<Map<String,Object>> res = new ArrayList<>();
            for (Object r : (List<Object>) o) if (r instanceof Map) res.add((Map<String, Object>) r);
            return res;
        }
        return Collections.emptyList();
    }

    private Map<String,Object> deepCopy(Map<String,Object> m) {
        Map<String,Object> out = new LinkedHashMap<>();
        for (Map.Entry<String,Object> e : m.entrySet()) {
            Object v = e.getValue();
            if (v instanceof Map) v = deepCopy((Map<String, Object>) v);
            out.put(e.getKey(), v);
        }
        return out;
    }

    private String s(Object o) { return o==null? "": String.valueOf(o); }
}
