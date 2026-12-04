package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import io.lettuce.core.RedisClient;
import io.lettuce.core.RedisURI;
import io.lettuce.core.api.StatefulRedisConnection;
import io.lettuce.core.api.sync.RedisCommands;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Direct Redis access for external key-value data sources
 * (GET/SET/DELETE/EXPIRE/INCR, optionally a hash field).
 */
@Service
public class DirectRedisKeyValueService {

    private static final Logger logger = LoggerFactory.getLogger(DirectRedisKeyValueService.class);

    /** Connection cache per data source id (Lettuce connections are thread-safe). */
    private final Map<Long, StatefulRedisConnection<String, String>> connections = new ConcurrentHashMap<>();
    private final Map<Long, RedisClient> clients = new ConcurrentHashMap<>();

    public Map<String, Object> execute(DataSource ds, String operation, Map<String, Object> request) {
        Map<String, Object> result = new HashMap<>();
        try {
            RedisCommands<String, String> redis = connection(ds).sync();
            String key = String.valueOf(request.get("key"));
            String field = request.get("field") != null ? String.valueOf(request.get("field")) : null;

            Object data = null;
            switch (operation.toUpperCase()) {
                case "SET" -> {
                    String value = String.valueOf(request.get("value"));
                    if (field != null && !field.isBlank()) {
                        redis.hset(key, field, value);
                    } else {
                        redis.set(key, value);
                    }
                    data = value;
                }
                case "DELETE", "DEL" -> data = field != null && !field.isBlank()
                        ? redis.hdel(key, field)
                        : redis.del(key);
                case "EXPIRE" -> {
                    long ttl = Long.parseLong(String.valueOf(request.getOrDefault("ttlSeconds", "0")));
                    data = redis.expire(key, ttl);
                }
                case "INCR" -> {
                    long by = Long.parseLong(String.valueOf(request.getOrDefault("incrementBy", "1")));
                    data = field != null && !field.isBlank()
                            ? redis.hincrby(key, field, by)
                            : redis.incrby(key, by);
                }
                default -> data = field != null && !field.isBlank()
                        ? redis.hget(key, field)
                        : redis.get(key);
            }
            result.put("success", true);
            result.put("data", data);
            result.put("connectionMode", "DIRECT");
            return result;
        } catch (Exception e) {
            logger.error("Direct Redis {} on datasource {} failed: {}", operation, ds.getId(), e.getMessage());
            result.put("success", false);
            result.put("error", "Redis (direct): " + e.getMessage());
            return result;
        }
    }

    private StatefulRedisConnection<String, String> connection(DataSource ds) {
        return connections.compute(ds.getId(), (id, existing) -> {
            if (existing != null && existing.isOpen()) {
                return existing;
            }
            RedisURI.Builder uri = RedisURI.builder()
                    .withHost(ds.getHost() != null ? ds.getHost() : "localhost")
                    .withPort(ds.getPort() != null ? ds.getPort() : 6379)
                    .withTimeout(Duration.ofSeconds(5));
            if (ds.getPassword() != null && !ds.getPassword().isBlank()) {
                uri.withPassword(ds.getPassword().toCharArray());
            }
            try {
                int dbIndex = Integer.parseInt(ds.getDatabase());
                uri.withDatabase(dbIndex);
            } catch (Exception ignored) {
                // database empty or not an index -> default DB 0
            }
            RedisClient client = RedisClient.create(uri.build());
            clients.put(id, client);
            logger.info("Direct Redis connection opened for datasource {} ({}:{})",
                    id, ds.getHost(), ds.getPort());
            return client.connect();
        });
    }

    @PreDestroy
    void shutdown() {
        connections.values().forEach(StatefulRedisConnection::close);
        clients.values().forEach(RedisClient::shutdown);
    }
}
