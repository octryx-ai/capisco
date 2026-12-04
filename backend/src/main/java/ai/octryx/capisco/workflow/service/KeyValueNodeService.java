package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

/** Runs key-value nodes against Redis and DynamoDB data sources. */
@Service
public class KeyValueNodeService {

    private static final Logger logger = LoggerFactory.getLogger(KeyValueNodeService.class);

    @Autowired
    private DataSourceRepository dataSourceRepository;

    @Autowired
    private ai.octryx.capisco.datamanagement.datasource.service.DirectRedisKeyValueService directRedisService;

    @Autowired
    private ai.octryx.capisco.datamanagement.datasource.service.KeyValueService keyValueService;

    /** With "mode" the full KeyValueService runs; without it a Redis read (dataSourceId, key, optional field). */
    public Map<String, Object> execute(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> result = new HashMap<>();
        if (configuration == null) {
            result.put("success", false);
            result.put("error", "Missing configuration");
            return result;
        }

        Object type = configuration.get("mode");
        if (type != null && !String.valueOf(type).isBlank()) {
            return viaKeyValueService(configuration, variables, String.valueOf(type));
        }

        Object dsIdObj = configuration.get("dataSourceId");
        String keyTemplate = configuration.get("key") != null ? String.valueOf(configuration.get("key")) : null;
        String fieldTemplate = configuration.get("field") != null ? String.valueOf(configuration.get("field")) : null;
        String valueTemplate = configuration.get("value") != null ? String.valueOf(configuration.get("value")) : null;
        String ttlTemplate = configuration.get("ttlSeconds") != null ? String.valueOf(configuration.get("ttlSeconds")) : null;
        String incrByTemplate = configuration.get("incrementBy") != null ? String.valueOf(configuration.get("incrementBy")) : null;
        String operation = configuration.get("operation") != null ? String.valueOf(configuration.get("operation")) : "GET";

        if (!(dsIdObj instanceof Number) || keyTemplate == null || keyTemplate.isBlank()) {
            result.put("success", false);
            result.put("error", "Missing dataSourceId or key");
            return result;
        }

        Long dataSourceId = ((Number) dsIdObj).longValue();
        Optional<DataSource> dsOpt = dataSourceRepository.findById(dataSourceId);
        if (dsOpt.isEmpty()) {
            result.put("success", false);
            result.put("error", "DataSource not found: " + dataSourceId);
            return result;
        }

        DataSource ds = dsOpt.get();
        try {
            String key = interpolate(keyTemplate, variables);
            String field = fieldTemplate != null ? interpolate(fieldTemplate, variables) : null;
            String value = valueTemplate != null ? interpolate(valueTemplate, variables) : null;

            Map<String, Object> request = new HashMap<>();
            request.put("key", key);
            if (field != null && !field.isBlank()) {
                request.put("field", field);
            }
            Map<String, Object> response;
            if ("SET".equalsIgnoreCase(operation)) {
                if (value == null) {
                    throw new IllegalArgumentException("Value is required for SET operation");
                }
                request.put("value", value);
                response = directRedisService.execute(ds, "SET", request);
            } else if ("DELETE".equalsIgnoreCase(operation) || "DEL".equalsIgnoreCase(operation)) {
                response = directRedisService.execute(ds, "DELETE", request);
            } else if ("EXPIRE".equalsIgnoreCase(operation)) {
                if (ttlTemplate == null) {
                    throw new IllegalArgumentException("ttlSeconds is required for EXPIRE operation");
                }
                String ttlResolved = interpolate(ttlTemplate, variables);
                int ttlSeconds = Integer.parseInt(ttlResolved);
                request.put("ttlSeconds", ttlSeconds);
                response = directRedisService.execute(ds, "EXPIRE", request);
            } else if ("INCR".equalsIgnoreCase(operation)) {
                String incrResolved = incrByTemplate != null ? interpolate(incrByTemplate, variables) : "1";
                int incrementBy = Integer.parseInt(incrResolved);
                request.put("incrementBy", incrementBy);
                response = directRedisService.execute(ds, "INCR", request);
            } else {
                response = directRedisService.execute(ds, "GET", request);
            }
            Object outputVar = configuration.get("outputVar");
            if (outputVar instanceof String && !((String) outputVar).isBlank()) {
                Object data = response.get("data");
                response.put((String) outputVar, data);
            }
            return response;
        } catch (Exception e) {
            logger.error("KV read failed for datasource {}: {}", dataSourceId, e.getMessage());
            result.put("success", false);
            result.put("error", e.getMessage());
            return result;
        }
    }

    /**
     * Redis and DynamoDB reads and writes through the same KeyValueService as the REST interface.
     * Configuration: mode read|write, dataSourceId, operation and its fields; strings take ${var} placeholders.
     */
    private Map<String, Object> viaKeyValueService(Map<String, Object> configuration,
                                                     Map<String, Object> variables,
                                                     String mode) {
        Map<String, Object> result = new HashMap<>();
        Object dsIdObj = configuration.get("dataSourceId");
        if (!(dsIdObj instanceof Number)) {
            result.put("success", false);
            result.put("error", "Missing dataSourceId");
            return result;
        }
        try {
            Map<String, Object> request = new HashMap<>();
            configuration.forEach((k, v) -> {
                if ("dataSourceId".equals(k) || "mode".equals(k)) return;
                request.put(k, resolve(v, variables));
            });
            Long dsId = ((Number) dsIdObj).longValue();
            Map<String, Object> response = "write".equalsIgnoreCase(mode)
                    ? keyValueService.write(dsId, request)
                    : keyValueService.read(dsId, request);
            result.putAll(response);
            result.putIfAbsent("success", true);
        } catch (Exception e) {
            logger.error("Key-Value node failed: {}", e.getMessage());
            result.put("success", false);
            result.put("error", e.getMessage());
        }
        return result;
    }

    /** Substitute placeholders in nested maps and lists as well. */
    @SuppressWarnings("unchecked")
    private Object resolve(Object value, Map<String, Object> variables) {
        if (value instanceof Map<?, ?> m) {
            Map<String, Object> out = new HashMap<>();
            m.forEach((k, v) -> out.put(String.valueOf(k), resolve(v, variables)));
            return out;
        }
        if (value instanceof java.util.List<?> l) {
            java.util.List<Object> out = new java.util.ArrayList<>();
            l.forEach(v -> out.add(resolve(v, variables)));
            return out;
        }
        return WorkflowValueResolver.resolve(value, variables);
    }

    /** One uniform resolution for all nodes - including paths and list positions. */
    private String interpolate(String template, Map<String, Object> variables) {
        return WorkflowValueResolver.interpolate(template, variables);
    }
}
