package ai.octryx.capisco.workflow.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class JoinNodeService {
    private static final Logger logger = LoggerFactory.getLogger(JoinNodeService.class);

    /**
     * configuration: { joinType, leftKey, rightKey, leftAlias?, rightAlias?, leftVar?, rightVar?, outputVar? }
     * variables: arrays under leftVar/rightVar (default 'left'/'right')
     */
    public Map<String, Object> evaluate(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> out = new HashMap<>();
        try {
            String type = String.valueOf(configuration.getOrDefault("joinType", "INNER")).toUpperCase(Locale.ROOT);
            String leftKey = String.valueOf(configuration.getOrDefault("leftKey", ""));
            String rightKey = String.valueOf(configuration.getOrDefault("rightKey", ""));
            String leftVar = String.valueOf(configuration.getOrDefault("leftVar", "left"));
            String rightVar = String.valueOf(configuration.getOrDefault("rightVar", "right"));
            String outVar = configuration.get("outputVar") instanceof String ? (String) configuration.get("outputVar") : null;

            List<Map<String,Object>> left = toRowList(variables != null ? variables.get(leftVar) : null);
            List<Map<String,Object>> right = toRowList(variables != null ? variables.get(rightVar) : null);

            List<Map<String,Object>> result = join(left, right, leftKey, rightKey, type);
            out.put("success", true);
            out.put("data", result);
            if (outVar != null) out.put(outVar, result);
            return out;
        } catch (Exception e) {
            logger.error("Join evaluation failed: {}", e.getMessage());
            out.put("success", false);
            out.put("error", e.getMessage());
            return out;
        }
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

    private List<Map<String,Object>> join(List<Map<String,Object>> left, List<Map<String,Object>> right, String lKey, String rKey, String type) {
        Map<Object, List<Map<String,Object>>> rightIdx = new HashMap<>();
        for (Map<String,Object> r : right) {
            rightIdx.computeIfAbsent(r.get(rKey), k -> new ArrayList<>()).add(r);
        }
        List<Map<String,Object>> out = new ArrayList<>();
        Set<Object> matchedRight = new HashSet<>();
        for (Map<String,Object> l : left) {
            Object key = l.get(lKey);
            List<Map<String,Object>> matches = rightIdx.getOrDefault(key, Collections.emptyList());
            if (!matches.isEmpty()) {
                for (Map<String,Object> r : matches) {
                    Map<String,Object> rec = new LinkedHashMap<>();
                    rec.putAll(l); rec.putAll(r);
                    out.add(rec);
                }
                matchedRight.add(key);
            } else if ("LEFT".equals(type) || "FULL".equals(type)) {
                Map<String,Object> rec = new LinkedHashMap<>();
                rec.putAll(l); // right nulls are implicit
                out.add(rec);
            }
        }
        if ("RIGHT".equals(type) || "FULL".equals(type)) {
            for (Map<String,Object> r : right) {
                Object key = r.get(rKey);
                if (!matchedRight.contains(key)) {
                    Map<String,Object> rec = new LinkedHashMap<>();
                    rec.putAll(r);
                    out.add(rec);
                }
            }
        }
        return out;
    }
}

