package ai.octryx.capisco.datamanagement.datasource.service;

import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Conversion between plain Java values and DynamoDB attribute values. */
final class DynamoAttributes {

    private DynamoAttributes() {
    }

    /** Map -> DynamoDB attributes: string, number, bool, null, nested map/list. */
    static Map<String, AttributeValue> toAttributes(Map<String, Object> values) {
        Map<String, AttributeValue> out = new LinkedHashMap<>();
        values.forEach((k, v) -> out.put(k, toAttribute(v)));
        return out;
    }

    @SuppressWarnings("unchecked")
    static AttributeValue toAttribute(Object v) {
        if (v == null) return AttributeValue.builder().nul(true).build();
        if (v instanceof Number n) return AttributeValue.builder().n(String.valueOf(n)).build();
        if (v instanceof Boolean b) return AttributeValue.builder().bool(b).build();
        if (v instanceof Map<?, ?> m) return AttributeValue.builder().m(toAttributes((Map<String, Object>) m)).build();
        if (v instanceof List<?> l) {
            List<AttributeValue> list = new ArrayList<>();
            l.forEach(e -> list.add(toAttribute(e)));
            return AttributeValue.builder().l(list).build();
        }
        return AttributeValue.builder().s(String.valueOf(v)).build();
    }

    static Map<String, Object> fromAttributes(Map<String, AttributeValue> attrs) {
        Map<String, Object> out = new LinkedHashMap<>();
        attrs.forEach((k, v) -> out.put(k, fromAttribute(v)));
        return out;
    }

    private static Object fromAttribute(AttributeValue v) {
        if (v == null || Boolean.TRUE.equals(v.nul())) return null;
        if (v.b() != null) {
            return java.util.Base64.getEncoder().encodeToString(v.b().asByteArray());
        }
        if (v.s() != null) return v.s();
        if (v.n() != null) {
            try {
                return v.n().contains(".") ? Double.parseDouble(v.n()) : Long.parseLong(v.n());
            } catch (NumberFormatException e) {
                return v.n();
            }
        }
        if (v.bool() != null) return v.bool();
        if (v.hasM()) return fromAttributes(v.m());
        if (v.hasL()) {
            List<Object> list = new ArrayList<>();
            v.l().forEach(e -> list.add(fromAttribute(e)));
            return list;
        }
        return v.toString();
    }
}
