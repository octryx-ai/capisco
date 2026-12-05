package ai.octryx.capisco.script.processor;

import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.temporal.TemporalAccessor;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Converts script input into native JavaScript values and script results back into plain Java objects. */
final class JsValueConverter {

    private static final Logger logger = LoggerFactory.getLogger(JsValueConverter.class);
    private static final int MAX_DEPTH = 64;

    private final Value objectConstructor;
    private final Value arrayConstructor;

    JsValueConverter(Context context) {
        Value bindings = context.getBindings("js");
        this.objectConstructor = bindings.getMember("Object");
        this.arrayConstructor = bindings.getMember("Array");
    }

    /**
     * Maps become JS objects and collections JS arrays, so keys work as variables (with, Object.keys, JSON).
     * Decimals become numbers and dates or ids their text; anything else stays an opaque host value.
     */
    Object toJs(Object value) {
        return toJs(value, 0);
    }

    private Object toJs(Object value, int depth) {
        if (value == null || value instanceof String || value instanceof Boolean || value instanceof Character
                || value instanceof Integer || value instanceof Long || value instanceof Double
                || value instanceof Float || value instanceof Short || value instanceof Byte) {
            return value;
        }
        if (value instanceof BigDecimal || value instanceof BigInteger || value instanceof Number) {
            return ((Number) value).doubleValue();
        }
        if (value instanceof Enum<?> e) {
            return e.name();
        }
        if (value instanceof TemporalAccessor || value instanceof Date || value instanceof UUID) {
            return value.toString();
        }
        if (depth >= MAX_DEPTH) {
            return value;
        }
        if (value instanceof Map<?, ?> map) {
            Value object = objectConstructor.newInstance();
            map.forEach((k, v) -> object.putMember(String.valueOf(k), toJs(v, depth + 1)));
            return object;
        }
        if (value instanceof Collection<?> || value instanceof Object[]) {
            Collection<?> items = value instanceof Collection<?> c ? c : List.of((Object[]) value);
            Value array = arrayConstructor.newInstance();
            long index = 0;
            for (Object item : items) {
                array.setArrayElement(index++, toJs(item, depth + 1));
            }
            return array;
        }
        return value;
    }

    /** Converts a GraalVM value into plain Java objects so it outlives the context. */
    static Object toJava(Value value) {
        if (value == null || value.isNull()) {
            return null;
        }
        if (value.isString()) {
            return value.asString();
        }
        if (value.isNumber()) {
            if (value.fitsInInt()) return value.asInt();
            if (value.fitsInLong()) return value.asLong();
            if (value.fitsInFloat()) return value.asFloat();
            return value.asDouble();
        }
        if (value.isBoolean()) {
            return value.asBoolean();
        }
        if (value.hasArrayElements()) {
            List<Object> list = new ArrayList<>();
            int size = (int) value.getArraySize();
            for (int i = 0; i < size; i++) {
                list.add(toJava(value.getArrayElement(i)));
            }
            return list;
        }
        if (value.hasMembers()) {
            Map<String, Object> map = new HashMap<>();
            for (String key : value.getMemberKeys()) {
                map.put(key, toJava(value.getMember(key)));
            }
            return map;
        }
        try {
            return value.isHostObject() ? value.asHostObject() : value.toString();
        } catch (Exception e) {
            logger.warn("Failed to convert value to Java: {}", e.getMessage());
            return "[Conversion error: " + e.getMessage() + "]";
        }
    }
}
