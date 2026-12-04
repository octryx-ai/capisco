package ai.octryx.capisco.datamanagement.datasource.service;

import org.junit.jupiter.api.Test;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.DynamoDbException;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemResponse;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** UPDATE_ITEM: SET / REMOVE on a map path with placeholders only . */
class KeyValueUpdateItemTest {

    static final String ITEM = "8a7f-\"; DROP"; // names and values never become expression text

    @Test
    void setAndRemoveUsePlaceholdersForEveryNameAndValue() {
        var u = KeyValueService.updateExpression(
                List.of(Map.of("path", List.of("marks", ITEM), "value", Map.of("mark", "priority", "priority_type", "other")),
                        Map.of("path", "updated_at", "value", 1761213600)),
                List.of(Map.of("path", List.of("marks", "old-ord"))));
        assertEquals("SET #n0.#n1 = :v0, #n2 = :v1 REMOVE #n3.#n4", u.expression());
        assertEquals(Map.of("#n0", "marks", "#n1", ITEM, "#n2", "updated_at", "#n3", "marks", "#n4", "old-ord"), u.names());
        assertEquals("priority", u.values().get(":v0").m().get("mark").s());
        assertEquals("1761213600", u.values().get(":v1").n());
        assertEquals(List.of(List.of("marks")), u.parents());
        assertFalse(u.expression().contains(ITEM));
        var remove = KeyValueService.updateExpression(null, Map.of("path", List.of("marks", ITEM)));
        assertEquals("REMOVE #n0.#n1", remove.expression());
        assertTrue(remove.values().isEmpty());
    }

    @Test
    void emptyOrMalformedRequestsAreRefused() {
        assertThrows(IllegalArgumentException.class, () -> KeyValueService.updateExpression(null, null));
        assertThrows(IllegalArgumentException.class, () -> KeyValueService.updateExpression(List.of(Map.of("path", "a")), null), "no value");
        assertThrows(IllegalArgumentException.class, () -> KeyValueService.updateExpression(List.of(Map.of("path", List.of(), "value", 1)), null));
        assertThrows(IllegalArgumentException.class, () -> KeyValueService.updateExpression(List.of(Map.of("path", List.of("a", ""), "value", 1)), null));
        assertThrows(IllegalArgumentException.class, () -> KeyValueService.updateExpression("SET x = 1", null));
    }

    @Test
    void missingMapIsCreatedOnceWithIfNotExistsAndTheUpdateRepeated() {
        var calls = new ArrayList<UpdateItemRequest>();
        var client = client(r -> {
            calls.add(r);
            if (calls.size() == 1) {
                throw DynamoDbException.builder().message("The document path provided in the update expression is invalid for update").build();
            }
        });
        var service = new KeyValueService(null, null, null, null);
        var out = new LinkedHashMap<String, Object>();
        service.updateItem(client, new HashMap<>(Map.of("table", "demo-order-marks", "key", Map.of("pk", "1001#order#Xk3"),
                "set", List.of(Map.of("path", List.of("marks", "ord-1"), "value", Map.of("mark", "standard"))))), out);
        assertEquals(3, calls.size());
        assertEquals("SET #n0 = if_not_exists(#n0, :empty)", calls.get(1).updateExpression());
        assertEquals(Map.of("#n0", "marks"), calls.get(1).expressionAttributeNames());
        assertEquals(calls.get(0), calls.get(2), "the original update, repeated");
        assertEquals(AttributeValue.builder().s("1001#order#Xk3").build(), calls.get(2).key().get("pk"));
        assertEquals(1, out.get("createdMaps"));
        assertEquals(1, out.get("set"));
    }

    @Test
    void otherErrorsAreNotRetried() {
        var calls = new ArrayList<UpdateItemRequest>();
        var client = client(r -> {
            calls.add(r);
            throw DynamoDbException.builder().message("AccessDenied").build();
        });
        var service = new KeyValueService(null, null, null, null);
        assertThrows(DynamoDbException.class, () -> service.updateItem(client, new HashMap<>(Map.of("table", "t", "key", Map.of("pk", "x"),
                "remove", List.of(Map.of("path", List.of("marks", "ord-1"))))), new HashMap<>()));
        assertEquals(1, calls.size());
    }

    /** A DynamoDB client that only knows updateItem. */
    static DynamoDbClient client(java.util.function.Consumer<UpdateItemRequest> onUpdate) {
        return (DynamoDbClient) java.lang.reflect.Proxy.newProxyInstance(DynamoDbClient.class.getClassLoader(),
                new Class<?>[]{DynamoDbClient.class}, (proxy, method, args) -> {
                    if (method.getName().equals("updateItem") && args.length == 1 && args[0] instanceof UpdateItemRequest r) {
                        onUpdate.accept(r);
                        return UpdateItemResponse.builder().build();
                    }
                    throw new UnsupportedOperationException(method.getName());
                });
    }
}
