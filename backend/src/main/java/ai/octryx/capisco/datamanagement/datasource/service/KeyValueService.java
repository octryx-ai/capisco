package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import redis.clients.jedis.Jedis;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.DeleteItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.datamanagement.datasource.service.KeyValueRequests.asInt;
import static ai.octryx.capisco.datamanagement.datasource.service.KeyValueRequests.requiredMap;
import static ai.octryx.capisco.datamanagement.datasource.service.KeyValueRequests.requiredStr;
import static ai.octryx.capisco.datamanagement.datasource.service.KeyValueRequests.str;

/**
 * Read and write path for key-value datasources (REDIS, DYNAMODB). Credentials lie encrypted on the
 * DataSource entity as with JDBC (password/username via EncryptDecryptConverter).
 */
@Service
public class KeyValueService {
    private static final Logger logger = LoggerFactory.getLogger(KeyValueService.class);
    private static final int MAX_SCAN = 1000;

    private final DataSourceRepository dataSourceRepository;
    private final ai.octryx.capisco.appbuilder.service.ApprovalPolicyService approvalPolicy;
    private final KeyValueConnections connections;
    private final KeyValueLocks locks;

    public KeyValueService(DataSourceRepository dataSourceRepository,
                           ai.octryx.capisco.appbuilder.service.ApprovalPolicyService approvalPolicy,
                           AwsClientConfiguration awsSupport,
                           ai.octryx.capisco.environment.EnvironmentVariableService variables) {
        this.dataSourceRepository = dataSourceRepository;
        this.approvalPolicy = approvalPolicy;
        this.connections = new KeyValueConnections(awsSupport, variables);
        this.locks = new KeyValueLocks(connections);
    }

    // ------------------------------------------------------------------ Reading

    @Transactional(readOnly = true)
    public Map<String, Object> read(Long dataSourceId, Map<String, Object> request) {
        DataSource ds = load(dataSourceId);
        String operation = str(request.get("operation"), ds.getSourceType() == DataSourceType.REDIS ? "GET" : "GET_ITEM");
        return switch (ds.getSourceType()) {
            case REDIS -> redisRead(ds, operation, request);
            case DYNAMODB -> dynamoRead(ds, operation, request);
            default -> throw notKeyValue(ds);
        };
    }

    // ------------------------------------------------------------------ Writing

    @Transactional(readOnly = true)
    public Map<String, Object> write(Long dataSourceId, Map<String, Object> request) {
        DataSource ds = load(dataSourceId);
        // Endpoint-side four-eyes policy: policed targets only over the approval path
        approvalPolicy.enforce(
                ai.octryx.capisco.appbuilder.model.ApprovalPolicy.TargetType.KV_WRITE,
                dataSourceId, ds.getName());
        String operation = str(request.get("operation"), ds.getSourceType() == DataSourceType.REDIS ? "SET" : "PUT_ITEM");
        // Locks apply to every key-value source, so they are handled before the branch by kind.
        if ("LOCK".equalsIgnoreCase(operation)) {
            return locks.lock(ds, request);
        }
        if ("UNLOCK".equalsIgnoreCase(operation)) {
            return locks.unlock(ds, request);
        }
        Map<String, Object> result = switch (ds.getSourceType()) {
            case REDIS -> redisWrite(ds, operation, request);
            case DYNAMODB -> dynamoWrite(ds, operation, request);
            default -> throw notKeyValue(ds);
        };
        logger.info("KV write to '{}': {} -> {}", ds.getName(), operation, result.get("success"));
        return result;
    }

    /** Connection test: Redis PING or a DynamoDB table listing. */
    @Transactional(readOnly = true)
    public Map<String, Object> ping(Long dataSourceId) {
        return pingDataSource(load(dataSourceId));
    }

    /** Connection test on a (possibly transient) DataSource - for test-connection before saving. */
    public Map<String, Object> pingDataSource(DataSource ds) {
        Map<String, Object> out = new LinkedHashMap<>();
        try {
            switch (ds.getSourceType()) {
                case REDIS -> {
                    try (Jedis jedis = connections.jedis(ds)) {
                        out.put("pong", jedis.ping());
                    }
                }
                case DYNAMODB -> {
                    try (DynamoDbClient client = connections.dynamo(ds)) {
                        out.put("tables", client.listTables(b -> b.limit(10)).tableNames());
                    }
                }
                default -> throw new IllegalArgumentException("Not a key-value source: " + ds.getSourceType());
            }
            out.put("success", true);
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            out.put("success", false);
            out.put("message", e.getMessage());
        }
        return out;
    }

    // ------------------------------------------------------------------ Redis

    private Map<String, Object> redisRead(DataSource ds, String operation, Map<String, Object> request) {
        Map<String, Object> out = new LinkedHashMap<>();
        // Check mandatory fields BEFORE establishing the connection
        String op = operation.toUpperCase();
        if (("GET".equals(op) || "HGETALL".equals(op))) {
            requiredStr(request, "key");
        } else if (!"SCAN".equals(op)) {
            throw new IllegalArgumentException("Unknown Redis read operation: " + operation);
        }
        try (Jedis jedis = connections.jedis(ds)) {
            switch (op) {
                case "GET" -> {
                    String key = requiredStr(request, "key");
                    out.put("key", key);
                    out.put("value", jedis.get(key));
                    out.put("exists", jedis.exists(key));
                }
                case "HGETALL" -> {
                    String key = requiredStr(request, "key");
                    out.put("key", key);
                    out.put("value", jedis.hgetAll(key));
                }
                case "SCAN" -> {
                    String pattern = str(request.get("pattern"), "*");
                    int limit = Math.min(asInt(request.get("limit"), 100), MAX_SCAN);
                    List<String> keys = new ArrayList<>();
                    var params = new redis.clients.jedis.params.ScanParams().match(pattern).count(200);
                    String cursor = "0";
                    do {
                        var scan = jedis.scan(cursor, params);
                        cursor = scan.getCursor();
                        for (String k : scan.getResult()) {
                            if (keys.size() >= limit) break;
                            keys.add(k);
                        }
                    } while (!"0".equals(cursor) && keys.size() < limit);
                    out.put("keys", keys);
                    out.put("truncated", keys.size() >= limit);
                }
                default -> throw new IllegalArgumentException("Unknown Redis read operation: " + operation);
            }
        }
        out.put("success", true);
        return out;
    }

    private Map<String, Object> redisWrite(DataSource ds, String operation, Map<String, Object> request) {
        Map<String, Object> out = new LinkedHashMap<>();
        // Check mandatory fields BEFORE establishing the connection
        String op = operation.toUpperCase();
        String key = switch (op) {
            case "SET", "DEL" -> requiredStr(request, "key");
            default -> throw new IllegalArgumentException("Unknown Redis write operation: " + operation);
        };
        String value = "SET".equals(op) ? requiredStr(request, "value") : null;

        try (Jedis jedis = connections.jedis(ds)) {
            if ("SET".equals(op)) {
                long ttl = asInt(request.get("ttlSeconds"), 0);
                if (ttl > 0) {
                    jedis.setex(key, ttl, value);
                } else {
                    jedis.set(key, value);
                }
                out.put("key", key);
                out.put("ttlSeconds", ttl > 0 ? ttl : null);
            } else {
                out.put("key", key);
                out.put("deleted", jedis.del(key));
            }
        }
        out.put("success", true);
        out.put("operation", op);
        return out;
    }

    // ------------------------------------------------------------------ DynamoDB

    private Map<String, Object> dynamoRead(DataSource ds, String operation, Map<String, Object> request) {
        Map<String, Object> out = new LinkedHashMap<>();
        try (DynamoDbClient client = connections.dynamo(ds)) {
            switch (operation.toUpperCase()) {
                case "LIST_TABLES" -> {
                    List<String> tables = new ArrayList<>();
                    String start = null;
                    do {
                        var b = software.amazon.awssdk.services.dynamodb.model.ListTablesRequest.builder().limit(100);
                        if (start != null) b.exclusiveStartTableName(start);
                        var resp = client.listTables(b.build());
                        tables.addAll(resp.tableNames());
                        start = resp.lastEvaluatedTableName();
                    } while (start != null && tables.size() < MAX_SCAN);
                    out.put("tables", tables);
                }
                case "GET_ITEM" -> {
                    String table = requiredStr(request, "table");
                    Map<String, AttributeValue> key = DynamoAttributes.toAttributes(requiredMap(request, "key"));
                    if (Boolean.TRUE.equals(request.get("lock"))) {
                        // Lock AND read in one call. Separate steps would leave a
                        // window in which another run could read the same record.
                        locks.readWithLock(client, table, key, request, out);
                        break;
                    }
                    // Read consistently unless explicitly deselected. Otherwise DynamoDB may
                    // deliver an older state.
                    boolean consistent = !Boolean.FALSE.equals(request.get("consistentRead"));
                    var resp = client.getItem(GetItemRequest.builder()
                            .tableName(table).key(key).consistentRead(consistent).build());
                    out.put("table", table);
                    out.put("found", resp.hasItem());
                    out.put("consistentRead", consistent);
                    out.put("item", resp.hasItem() ? DynamoAttributes.fromAttributes(resp.item()) : null);
                }
                case "SCAN" -> {
                    String table = requiredStr(request, "table");
                    int limit = Math.min(asInt(request.get("limit"), 100), MAX_SCAN);
                    var resp = client.scan(ScanRequest.builder().tableName(table).limit(limit).build());
                    List<Map<String, Object>> items = new ArrayList<>();
                    resp.items().forEach(i -> items.add(DynamoAttributes.fromAttributes(i)));
                    out.put("table", table);
                    out.put("items", items);
                    out.put("truncated", resp.lastEvaluatedKey() != null && !resp.lastEvaluatedKey().isEmpty());
                }
                default -> throw new IllegalArgumentException("Unknown DynamoDB read operation: " + operation);
            }
        }
        out.put("success", true);
        return out;
    }

    private Map<String, Object> dynamoWrite(DataSource ds, String operation, Map<String, Object> request) {
        Map<String, Object> out = new LinkedHashMap<>();
        try (DynamoDbClient client = connections.dynamo(ds)) {
            switch (operation.toUpperCase()) {
                case "PUT_ITEM" -> {
                    String table = requiredStr(request, "table");
                    Map<String, Object> item = requiredMap(request, "item");
                    Map<String, AttributeValue> attribute = DynamoAttributes.toAttributes(item);

                    // PUT_ITEM replaces the WHOLE record - a lock field that is not written along
                    // disappears in the process. Writing therefore releases the lock anyway.
                    String lockField = str(request.get("lockField"), KeyValueLocks.LOCK_FIELD);
                    boolean release = !Boolean.FALSE.equals(request.get("unlock"));
                    if (!release) {
                        Object until = request.get("lockedUntil");
                        if (until == null) {
                            throw new IllegalArgumentException(
                                    "unlock=false requires 'lockedUntil' - otherwise the lock would be lost on write");
                        }
                        attribute.put(lockField, AttributeValue.builder().n(String.valueOf(until)).build());
                    } else {
                        attribute.remove(lockField);
                    }

                    client.putItem(PutItemRequest.builder().tableName(table).item(attribute).build());
                    out.put("table", table);
                    out.put("item", item);
                    out.put("unlocked", release);
                }
                case "DELETE_ITEM" -> {
                    String table = requiredStr(request, "table");
                    Map<String, Object> key = requiredMap(request, "key");
                    client.deleteItem(DeleteItemRequest.builder().tableName(table).key(DynamoAttributes.toAttributes(key)).build());
                    out.put("table", table);
                    out.put("key", key);
                }
                case "UPDATE_ITEM" -> updateItem(client, request, out);
                default -> throw new IllegalArgumentException("Unknown DynamoDB write operation: " + operation);
            }
        }
        out.put("success", true);
        out.put("operation", operation.toUpperCase());
        return out;
    }

    /**
     * UPDATE_ITEM: changes single attributes - also single entries of a map - without reading or
     * replacing the record ({@code SET marks.#id = :entry} / {@code REMOVE marks.#id}).
     */
    void updateItem(DynamoDbClient client, Map<String, Object> request, Map<String, Object> out) {
        String table = requiredStr(request, "table");
        Map<String, Object> key = requiredMap(request, "key");
        DynamoUpdateExpression update = DynamoUpdateExpression.of(request.get("set"), request.get("remove"));
        try {
            client.updateItem(update.request(table, DynamoAttributes.toAttributes(key)));
        } catch (software.amazon.awssdk.services.dynamodb.model.DynamoDbException e) {
            if (!String.valueOf(e.getMessage()).contains("document path") || update.parents().isEmpty()) throw e;
            for (List<String> parent : update.parents()) {
                DynamoUpdateExpression create = DynamoUpdateExpression.createMapIfMissing(parent);
                client.updateItem(create.request(table, DynamoAttributes.toAttributes(key)));
            }
            client.updateItem(update.request(table, DynamoAttributes.toAttributes(key)));
            out.put("createdMaps", update.parents().size());
        }
        out.put("table", table);
        out.put("key", key);
        out.put("set", update.setCount());
        out.put("removed", update.removeCount());
    }

    /** Builds the placeholder-only UPDATE_ITEM expression from the set/remove lists. */
    static DynamoUpdateExpression updateExpression(Object set, Object remove) {
        return DynamoUpdateExpression.of(set, remove);
    }

    static IllegalArgumentException notKeyValue(DataSource ds) {
        return new IllegalArgumentException(
                "Datasource '" + ds.getName() + "' is not a key-value source (" + ds.getSourceType() + ")");
    }

    private DataSource load(Long id) {
        return dataSourceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + id));
    }
}
