package ai.octryx.capisco.script.processor;

import ai.octryx.capisco.script.config.ScriptSecurityConfig;
import jakarta.annotation.PreDestroy;
import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.EnvironmentAccess;
import org.graalvm.polyglot.HostAccess;
import org.graalvm.polyglot.PolyglotAccess;
import org.graalvm.polyglot.PolyglotException;
import org.graalvm.polyglot.ResourceLimits;
import org.graalvm.polyglot.Source;
import org.graalvm.polyglot.Value;
import org.graalvm.polyglot.io.IOAccess;
import org.graalvm.polyglot.proxy.ProxyExecutable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * JavaScript (and TypeScript fallback) on GraalVM: no Java classes, files, processes, environment or threads,
 * a statement limit and a hard timeout that cancels the context. Runs share one bounded pool of daemon threads.
 */
@Component
public class JavaScriptProcessor implements ScriptProcessor {
    private static final Logger logger = LoggerFactory.getLogger(JavaScriptProcessor.class);
    private static final int MAX_PARALLEL = 8;
    private static final int MAX_WAITING = 64;

    /** Host access only for collections; no public method access, so getClass() and reflection stay blocked. */
    private static final HostAccess COLLECTION_ACCESS = HostAccess.newBuilder()
            .allowArrayAccess(true)
            .allowListAccess(true)
            .allowMapAccess(true)
            .allowIterableAccess(true)
            .allowIteratorAccess(true)
            .build();

    private final ThreadPoolExecutor pool = newPool();

    @Autowired
    private ScriptSecurityConfig securityConfig;

    @Override
    public Map<String, Object> executeScript(String scriptContent, Map<String, Object> inputData, boolean cleanOutput) {
        ScriptSecurityConfig.LanguageConfig config = securityConfig.getLanguageConfig("javascript");
        if (config == null || !config.isEnabled()) {
            return ScriptResults.error("JavaScript execution is disabled");
        }
        Context context;
        try {
            context = newContext(config);
        } catch (Exception e) {
            logger.error("JavaScript context could not be created: {}", e.getMessage(), e);
            return ScriptResults.error("JavaScript execution error: " + e.getMessage());
        }
        try {
            return runBounded(context, scriptContent, inputData, Math.max(1, config.getTimeoutSeconds()), cleanOutput);
        } finally {
            closeQuietly(context, false);
        }
    }

    @Override
    public String getLanguageName() {
        return "javascript";
    }

    @PreDestroy
    void shutdown() {
        pool.shutdownNow();
    }

    /** No class lookup or loading, IO, processes, environment, threads, native code or polyglot bridge. */
    private static Context newContext(ScriptSecurityConfig.LanguageConfig config) {
        long statements = config.getMaxStatements() > 0 ? config.getMaxStatements() : Long.MAX_VALUE;
        return Context.newBuilder("js")
                .allowAllAccess(false)
                .allowHostAccess(COLLECTION_ACCESS)
                .allowHostClassLookup(className -> false)
                .allowHostClassLoading(false)
                .allowIO(IOAccess.NONE)
                .allowCreateProcess(false)
                .allowEnvironmentAccess(EnvironmentAccess.NONE)
                .allowCreateThread(false)
                .allowNativeAccess(false)
                .allowPolyglotAccess(PolyglotAccess.NONE)
                .allowExperimentalOptions(false)
                .resourceLimits(ResourceLimits.newBuilder().statementLimit(statements, null).build())
                .out(OutputStream.nullOutputStream())
                .err(OutputStream.nullOutputStream())
                .option("js.ecmascript-version", "2022")
                .option("engine.WarnInterpreterOnly", "false")
                .build();
    }

    /** On timeout the context is cancelled, which ends the script and frees its pool thread. */
    private Map<String, Object> runBounded(Context context, String scriptContent, Map<String, Object> inputData,
                                           int timeoutSeconds, boolean cleanOutput) {
        Future<Map<String, Object>> run;
        try {
            run = pool.submit(() -> executeInContext(context, scriptContent, inputData, cleanOutput));
        } catch (RejectedExecutionException e) {
            return ScriptResults.error("Too many scripts are running; try again later");
        }
        try {
            return run.get(timeoutSeconds, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            closeQuietly(context, true);
            run.cancel(true);
            logger.warn("Script execution timed out after {} seconds", timeoutSeconds);
            return ScriptResults.error("Script execution timed out after " + timeoutSeconds + " seconds");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            closeQuietly(context, true);
            return ScriptResults.error("Script execution was interrupted");
        } catch (ExecutionException e) {
            Throwable cause = e.getCause() != null ? e.getCause() : e;
            if (cause instanceof PolyglotException pe && pe.isResourceExhausted()) {
                return ScriptResults.error("Script stopped: statement limit reached");
            }
            logger.info("JavaScript execution error: {}", cause.getMessage());
            return ScriptResults.error("JavaScript execution error: " + cause.getMessage());
        }
    }

    private static void closeQuietly(Context context, boolean cancel) {
        try {
            context.close(cancel);
        } catch (Exception e) {
            logger.debug("Closing the script context: {}", e.getMessage());
        }
    }

    private static ThreadPoolExecutor newPool() {
        AtomicInteger counter = new AtomicInteger();
        ThreadPoolExecutor executor = new ThreadPoolExecutor(MAX_PARALLEL, MAX_PARALLEL, 30, TimeUnit.SECONDS,
                new LinkedBlockingQueue<>(MAX_WAITING), r -> {
                    Thread t = new Thread(r, "capisco-js-" + counter.incrementAndGet());
                    t.setDaemon(true);
                    return t;
                });
        executor.allowCoreThreadTimeOut(true);
        return executor;
    }

    private Map<String, Object> executeInContext(Context context, String scriptContent,
                                                 Map<String, Object> inputData, boolean cleanOutput) {
        Value bindings = context.getBindings("js");
        bindings.putMember("input", inputData != null ? new HashMap<>(inputData) : new HashMap<>());
        bindings.putMember("output", new HashMap<String, Object>());

        // A proxy is callable without opening host method access.
        Map<String, Object> console = new HashMap<>();
        console.put("log", (ProxyExecutable) args -> {
            StringBuilder sb = new StringBuilder();
            for (Value arg : args) {
                if (sb.length() > 0) sb.append(' ');
                sb.append(arg == null ? "null" : arg.toString());
            }
            logger.info("[Script] {}", sb);
            return null;
        });
        bindings.putMember("console", console);

        Value result = context.eval(Source.create("js", "var output = {};\n" + scriptContent + "\n;output;"));

        Map<String, Object> converted = new HashMap<>();
        if (result.hasMembers() && toJava(result) instanceof Map<?, ?> map) {
            @SuppressWarnings("unchecked")
            Map<String, Object> resultMap = (Map<String, Object>) map;
            converted = resultMap;
        }
        if (converted.isEmpty()) {
            Value output = bindings.getMember("output");
            for (String key : output.getMemberKeys()) {
                converted.put(key, toJava(output.getMember(key)));
            }
        }
        if (!cleanOutput) {
            converted.put("_executedWith", "GraalVM-JavaScript");
            converted.put("_executionTime", System.currentTimeMillis());
        }
        return ScriptResults.success(converted);
    }

    /** Converts a GraalVM value into plain Java objects so it outlives the context. */
    private Object toJava(Value value) {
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
