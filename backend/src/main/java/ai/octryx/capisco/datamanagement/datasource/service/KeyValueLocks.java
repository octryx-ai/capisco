package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import redis.clients.jedis.Jedis;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;
import software.amazon.awssdk.services.dynamodb.model.ReturnValue;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;

import java.util.LinkedHashMap;
import java.util.Map;

import static ai.octryx.capisco.datamanagement.datasource.service.KeyValueRequests.asInt;
import static ai.octryx.capisco.datamanagement.datasource.service.KeyValueRequests.requiredMap;
import static ai.octryx.capisco.datamanagement.datasource.service.KeyValueRequests.requiredStr;
import static ai.octryx.capisco.datamanagement.datasource.service.KeyValueRequests.str;

/**
 * Locks on key-value records, the same concept for every store. DynamoDB uses a conditional write on
 * the record, Redis a lock entry with an expiry.
 */
class KeyValueLocks {

    private static final Logger logger = LoggerFactory.getLogger(KeyValueService.class);

    /** Expiry field ON the record; its name is the attribute the connected store already carries. */
    static final String LOCK_FIELD = "locked_until";
    private static final long LOCK_WAIT_MS = 60000;
    private static final long LOCK_RETRY_MS = 1;

    private final KeyValueConnections connections;

    KeyValueLocks(KeyValueConnections connections) {
        this.connections = connections;
    }

    /** Takes the lock, retrying until {@code timeoutMs}; failing to get it is an error, never silent. */
    Map<String, Object> lock(DataSource ds, Map<String, Object> request) {
        long holdDuration = asInt(request.get("ttlSeconds"), 60);
        long waitUntil = System.currentTimeMillis() + asInt(request.get("timeoutMs"), (int) LOCK_WAIT_MS);
        long interval = Math.max(LOCK_RETRY_MS, asInt(request.get("retryMs"), 100));
        Map<String, Object> out = new LinkedHashMap<>();
        int attempts = 0;

        while (true) {
            attempts++;
            long now = System.currentTimeMillis() / 1000;
            boolean kept = switch (ds.getSourceType()) {
                case DYNAMODB -> lockDynamo(ds, request, now, now + holdDuration);
                case REDIS -> lockRedis(ds, request, holdDuration);
                default -> throw KeyValueService.notKeyValue(ds);
            };
            if (kept) {
                out.put("success", true);
                out.put("operation", "LOCK");
                out.put("locked", true);
                out.put("attempts", attempts);
                out.put("lockedUntil", now + holdDuration);
                out.put("key", request.get("key"));
                if (request.get("table") != null) out.put("table", request.get("table"));
                logger.info("Lock taken on '{}' {} (attempts: {})", ds.getName(), request.get("key"), attempts);
                return out;
            }
            if (System.currentTimeMillis() >= waitUntil) {
                throw new IllegalStateException("Lock on " + request.get("key") + " not obtained - "
                        + "after " + attempts + " attempts still taken");
            }
            pause(interval);
        }
    }

    /** Conditional write "lock field absent or expired"; the condition checks expiry itself, not a TTL deletion. */
    private boolean lockDynamo(DataSource ds, Map<String, Object> request, long now, long until) {
        String table = requiredStr(request, "table");
        Map<String, Object> key = requiredMap(request, "key");
        String field = str(request.get("lockField"), LOCK_FIELD);
        try (DynamoDbClient client = connections.dynamo(ds)) {
            client.updateItem(UpdateItemRequest.builder()
                    .tableName(table)
                    .key(DynamoAttributes.toAttributes(key))
                    .updateExpression("SET #lock = :until")
                    .conditionExpression("attribute_not_exists(#lock) OR #lock < :now")
                    .expressionAttributeNames(Map.of("#lock", field))
                    .expressionAttributeValues(Map.of(
                            ":until", AttributeValue.builder().n(String.valueOf(until)).build(),
                            ":now", AttributeValue.builder().n(String.valueOf(now)).build()))
                    .build());
            return true;
        } catch (ConditionalCheckFailedException e) {
            return false;
        }
    }

    /** Redis does the same natively: set only when absent, with an expiry. */
    private boolean lockRedis(DataSource ds, Map<String, Object> request, long holdDuration) {
        String key = requiredStr(request, "key");
        try (Jedis jedis = connections.jedis(ds)) {
            String response = jedis.set(lockKey(request, key), String.valueOf(System.currentTimeMillis()),
                    redis.clients.jedis.params.SetParams.setParams().nx().ex(holdDuration));
            return "OK".equals(response);
        }
    }

    Map<String, Object> unlock(DataSource ds, Map<String, Object> request) {
        Map<String, Object> out = new LinkedHashMap<>();
        switch (ds.getSourceType()) {
            case DYNAMODB -> {
                String table = requiredStr(request, "table");
                Map<String, Object> key = requiredMap(request, "key");
                String field = str(request.get("lockField"), LOCK_FIELD);
                try (DynamoDbClient client = connections.dynamo(ds)) {
                    client.updateItem(UpdateItemRequest.builder()
                            .tableName(table)
                            .key(DynamoAttributes.toAttributes(key))
                            .updateExpression("REMOVE #lock")
                            .expressionAttributeNames(Map.of("#lock", field))
                            .build());
                }
                out.put("table", table);
                out.put("key", key);
            }
            case REDIS -> {
                String key = requiredStr(request, "key");
                try (Jedis jedis = connections.jedis(ds)) {
                    jedis.del(lockKey(request, key));
                }
                out.put("key", key);
            }
            default -> throw KeyValueService.notKeyValue(ds);
        }
        out.put("success", true);
        out.put("operation", "UNLOCK");
        out.put("released", true);
        return out;
    }

    /** With Redis the lock lies next to the value, not inside it. */
    private String lockKey(Map<String, Object> request, String key) {
        return key + ":" + str(request.get("lockField"), LOCK_FIELD);
    }

    /** Locks and reads in ONE conditional write: ReturnValue.ALL_OLD returns the record as it was. */
    void readWithLock(DynamoDbClient client, String table, Map<String, AttributeValue> key,
                      Map<String, Object> request, Map<String, Object> out) {
        String field = str(request.get("lockField"), LOCK_FIELD);
        long holdDuration = asInt(request.get("ttlSeconds"), 60);
        long waitUntil = System.currentTimeMillis() + asInt(request.get("timeoutMs"), (int) LOCK_WAIT_MS);
        long interval = Math.max(LOCK_RETRY_MS, asInt(request.get("retryMs"), 100));
        int attempts = 0;

        while (true) {
            attempts++;
            long now = System.currentTimeMillis() / 1000;
            try {
                var resp = client.updateItem(UpdateItemRequest.builder()
                        .tableName(table)
                        .key(key)
                        .updateExpression("SET #lock = :until")
                        .conditionExpression("attribute_not_exists(#lock) OR #lock < :now")
                        .expressionAttributeNames(Map.of("#lock", field))
                        .expressionAttributeValues(Map.of(
                                ":until", AttributeValue.builder().n(String.valueOf(now + holdDuration)).build(),
                                ":now", AttributeValue.builder().n(String.valueOf(now)).build()))
                        .returnValues(ReturnValue.ALL_OLD)
                        .build());
                Map<String, AttributeValue> dataset = resp.attributes();
                boolean found = dataset != null && !dataset.isEmpty();
                out.put("table", table);
                out.put("found", found);
                out.put("locked", true);
                out.put("lockedUntil", now + holdDuration);
                out.put("attempts", attempts);
                out.put("item", found ? DynamoAttributes.fromAttributes(dataset) : null);
                logger.info("Lock taken and read on '{}' (attempts: {})", table, attempts);
                return;
            } catch (ConditionalCheckFailedException e) {
                if (System.currentTimeMillis() >= waitUntil) {
                    throw new IllegalStateException("Lock not obtained - after " + attempts
                            + " attempts still taken; nothing was read");
                }
                pause(interval);
            }
        }
    }

    private static void pause(long interval) {
        try {
            Thread.sleep(interval);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Waiting for the lock was interrupted");
        }
    }
}
