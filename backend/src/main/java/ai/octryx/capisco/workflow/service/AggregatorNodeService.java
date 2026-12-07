package ai.octryx.capisco.workflow.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class AggregatorNodeService {
    private static final Logger logger = LoggerFactory.getLogger(AggregatorNodeService.class);

    /**
     * configuration: { groupBy: [fields], aggregations: [{type, field, as}], inputVar?: string, outputVar?: string }
     * variables should contain an array under inputVar (default "data").
     */
    public Map<String, Object> evaluate(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> out = new HashMap<>();
        try {
            List<String> groupBy = toStringList(configuration.get("groupBy"));
            List<Map<String,Object>> aggregations = toMapList(configuration.get("aggregations"));
            String inputVar = configuration.get("inputVar") instanceof String in && !in.isBlank() ? in : "data";
            String outputVar =
                    configuration.get("outputVar") instanceof String o && !o.isBlank()
                            ? (String) configuration.get("outputVar")
                            : null;

            Object input = RunValues.find(variables, inputVar);
            List<Map<String,Object>> rows = toRowList(input);
            if (rows.isEmpty()) {
                out.put("success", true);
                out.put("data", Collections.emptyList());
                if (outputVar != null) out.put(outputVar, Collections.emptyList());
                return out;
            }

            Map<List<Object>, List<Map<String,Object>>> grouped = rows.stream().collect(Collectors.groupingBy(r -> groupKey(r, groupBy)));

            List<Map<String,Object>> result = new ArrayList<>();
            for (Map.Entry<List<Object>, List<Map<String, Object>>> entry : grouped.entrySet()) {
                Map<String,Object> rec = new LinkedHashMap<>();
                for (int i=0;i<groupBy.size();i++) rec.put(groupBy.get(i), entry.getKey().get(i));
                for (Map<String,Object> agg : aggregations) {
                    String type =
                            String.valueOf(agg.getOrDefault("type", "sum"))
                                    .toLowerCase(Locale.ROOT);
                    String field =
                            agg.get("field") != null ? String.valueOf(agg.get("field")) : null;
                    String as =
                            agg.get("as") != null
                                    ? String.valueOf(agg.get("as"))
                                    : (type + (field != null ? ("_" + field) : ""));
                    Object val = compute(type, field, entry.getValue());
                    rec.put(as, val);
                }
                result.add(rec);
            }
            out.put("success", true);
            out.put("data", result);
            if (outputVar != null) out.put(outputVar, result);
            return out;
        } catch (Exception e) {
            logger.error("Aggregator evaluation failed: {}", e.getMessage());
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

    private List<String> toStringList(Object o) {
        if (o instanceof List) {
            List<String> out = new ArrayList<>();
            for (Object e : (List<?>) o) out.add(String.valueOf(e));
            return out;
        }
        return Collections.emptyList();
    }

    @SuppressWarnings("unchecked")
    private List<Map<String,Object>> toMapList(Object o) {
        if (o instanceof List) return (List<Map<String, Object>>) o;
        return Collections.emptyList();
    }

    private List<Object> groupKey(Map<String,Object> row, List<String> keys) {
        List<Object> k = new ArrayList<>();
        for (String key : keys) k.add(row.get(key));
        return k;
    }

    private Object compute(String type, String field, List<Map<String,Object>> rows) {
        switch (type) {
            case "count":
                return rows.size();
            case "avg":
                double sum = 0;
                int n = 0;
                for (Map<String, Object> r : rows) {
                    Object v = r.get(field);
                    if (v instanceof Number) {
                        sum += ((Number) v).doubleValue();
                        n++;
                    }
                }
                return n==0? 0 : sum/n;
            case "min":
                Double min = null;
                for (Map<String, Object> r : rows) {
                    Object v = r.get(field);
                    if (v instanceof Number) {
                        double d = ((Number) v).doubleValue();
                        min = min == null ? d : Math.min(min, d);
                    }
                }
                return min;
            case "max":
                Double max = null;
                for (Map<String, Object> r : rows) {
                    Object v = r.get(field);
                    if (v instanceof Number) {
                        double d = ((Number) v).doubleValue();
                        max = max == null ? d : Math.max(max, d);
                    }
                }
                return max;
            case "sum":
            default:
                double s=0; for (Map<String,Object> r: rows){ Object v=r.get(field); if (v instanceof Number){ s+=((Number)v).doubleValue(); }}
                return s;
        }
    }
}

