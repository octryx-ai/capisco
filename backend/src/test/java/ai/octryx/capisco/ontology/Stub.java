package ai.octryx.capisco.ontology;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;

/** A proxy for an interface: named methods answer through a function, all others with an empty default. */
public final class Stub<T> {

    private final Class<T> type;
    private final Map<String, Function<Object[], Object>> answers = new HashMap<>();
    /** Every call by method name, with its arguments. */
    public final List<Object[]> calls = new java.util.ArrayList<>();
    public final List<String> called = new java.util.ArrayList<>();

    private Stub(Class<T> type) {
        this.type = type;
    }

    public static <T> Stub<T> of(Class<T> type) {
        return new Stub<>(type);
    }

    public Stub<T> on(String method, Function<Object[], Object> answer) {
        answers.put(method, answer);
        return this;
    }

    public T get() {
        return type.cast(Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type}, (proxy, method, args) -> {
            Object[] arguments = args == null ? new Object[0] : args;
            called.add(method.getName());
            calls.add(arguments);
            Function<Object[], Object> answer = answers.get(method.getName());
            if (answer != null) return answer.apply(arguments);
            if (method.getName().equals("toString")) return "Stub(" + type.getSimpleName() + ")";
            Class<?> r = method.getReturnType();
            if (r == Optional.class) return Optional.empty();
            if (List.class.isAssignableFrom(r) || r == Collection.class) return List.of();
            if (r == boolean.class) return false;
            if (r == long.class) return 0L;
            if (r == int.class) return 0;
            return null;
        }));
    }
}
