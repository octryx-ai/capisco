package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.privacy.PersonalDataMasking;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Validates chart page values and resolves masks the page was shown back to their real values. */
final class ChartQueryParameterResolver {

    private static final int MAX_VALUES = 100;

    private ChartQueryParameterResolver() {
    }

    /**
     * Page values: text, numbers, booleans or lists of them. A mask the page was shown stands for its value - the
     * statement compares real values, only the answer is masked.
     */
    static Map<String, Object> resolve(Map<String, Object> values, PersonalDataMasking masking) {
        if (values == null) {
            return Map.of();
        }
        if (values.size() > MAX_VALUES) {
            throw new IllegalArgumentException("At most " + MAX_VALUES + " page values.");
        }
        Map<String, Object> out = new LinkedHashMap<>();
        values.forEach((k, v) -> {
            if (v instanceof Collection<?> list) {
                List<Object> items = new ArrayList<>();
                for (Object item : list) {
                    scalar(item);
                    items.add(item);
                }
                out.put(k, masking == null ? items : masking.resolveParams(items));
            } else {
                scalar(v);
                out.put(k, v);
            }
        });
        if (masking == null) {
            return out;
        }
        Map<String, Object> scalars = new LinkedHashMap<>();
        out.forEach((k, v) -> {
            if (!(v instanceof List<?>)) scalars.put(k, v);
        });
        Map<String, Object> resolvedScalars = masking.resolveValues(scalars);
        resolvedScalars.forEach(out::put);
        return out;
    }

    private static void scalar(Object v) {
        if (v != null && !(v instanceof String || v instanceof Number || v instanceof Boolean)) {
            throw new IllegalArgumentException("A page value must be text, a number, a boolean or a list of them.");
        }
    }
}
