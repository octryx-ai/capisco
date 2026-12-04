package ai.octryx.capisco.datamanagement.modelling;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Partitions as a rule rather than as a list. The retention cases carry the weight here. */
class PartitionPolicyTest {

    private static SchemaObject table(Map<String, Object> policy) {
        return SchemaObject.of(SchemaObject.TABLE, "orders", "PARTITIONED BY RANGE (booked_at)",
                SchemaObject.facts("partitioned", true, "partitionKey", "RANGE (booked_at)",
                        PartitionPolicy.FACT, policy));
    }

    @Test
    @DisplayName("Monthly, three ahead: the current period and three after it")
    void monthlyAhead() {
        PartitionPolicy policy = PartitionPolicy.of(
                table(Map.of("every", "MONTH", "ahead", 3)));
        List<PartitionPolicy.Slot> slots = policy.expected("orders", LocalDate.of(2026, 8, 23));

        assertEquals(4, slots.size());
        assertEquals("orders_2026_08", slots.get(0).name());
        assertEquals("orders_2026_11", slots.get(3).name());
        assertTrue(slots.get(0).bound().contains("FROM ('2026-08-01 00:00:00')"),
                slots.get(0).bound());
        assertTrue(slots.get(0).bound().contains("TO ('2026-09-01 00:00:00')"),
                slots.get(0).bound());
    }

    @Test
    @DisplayName("The boundaries meet exactly, so no row falls between two partitions")
    void boundariesMeet() {
        PartitionPolicy policy = PartitionPolicy.of(
                table(Map.of("every", "DAY", "ahead", 2)));
        List<PartitionPolicy.Slot> slots = policy.expected("t", LocalDate.of(2026, 12, 31));
        for (int i = 0; i < slots.size() - 1; i++) {
            assertEquals(slots.get(i).to(), slots.get(i + 1).from(),
                    "a gap here is a rejected insert on exactly one day of the year");
        }
    }

    @Test
    @DisplayName("Retention names the periods that ended longer ago than it allows")
    void retention() {
        PartitionPolicy policy = PartitionPolicy.of(
                table(Map.of("every", "MONTH", "ahead", 1, "retain", 2)));
        List<String> retired = policy.pastRetention("orders",
                List.of("orders_2026_05", "orders_2026_07", "orders_2026_08"),
                LocalDate.of(2026, 8, 23));

        // Cutoff is 2026-06-01: May is past it, July and August are not.
        assertEquals(List.of("orders_2026_05"), retired);
    }

    @Test
    @DisplayName("A partition whose name the policy cannot read is left alone")
    void unreadableNamesAreNotOurs() {
        PartitionPolicy policy = PartitionPolicy.of(
                table(Map.of("every", "MONTH", "ahead", 1, "retain", 1)));
        /* A name the policy cannot read is never treated as retired. */
        assertTrue(policy.pastRetention("orders",
                List.of("orders_archive_old", "orders_2026_13", "other_2020_01"),
                LocalDate.of(2026, 8, 23)).isEmpty());
    }

    @Test
    @DisplayName("Without retention nothing is ever retired")
    void noRetentionRetiresNothing() {
        PartitionPolicy policy = PartitionPolicy.of(
                table(Map.of("every", "MONTH", "ahead", 1)));
        assertTrue(policy.pastRetention("orders", List.of("orders_2019_01"),
                LocalDate.of(2026, 8, 23)).isEmpty());
    }

    @Test
    @DisplayName("Detaching is the default, because it keeps the rows")
    void detachIsTheDefault() {
        assertEquals(PartitionPolicy.DETACH,
                PartitionPolicy.of(table(Map.of("every", "MONTH", "ahead", 1))).action());
    }

    // --------------------------------------------------------- being refused

    @Test
    @DisplayName("A policy that cannot be read is refused, not guessed at")
    void unreadablePolicyIsRefused() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> PartitionPolicy.of(table(Map.of("every", "monthly-ish", "ahead", 3))));
        assertTrue(e.getMessage().contains("DAY, WEEK"), e.getMessage());
    }

    @Test
    @DisplayName("Keeping none ahead is refused - that is the outage it exists to prevent")
    void zeroAheadIsRefused() {
        assertThrows(IllegalArgumentException.class,
                () -> PartitionPolicy.of(table(Map.of("every", "MONTH", "ahead", 0))));
    }

    @Test
    @DisplayName("A table without a policy simply has none")
    void noPolicy() {
        assertEquals(null, PartitionPolicy.of(SchemaObject.of(SchemaObject.TABLE, "t", "TABLE",
                SchemaObject.facts("partitioned", false))));
    }

    // ---------------------------------------------------- through the diff

    @Test
    @DisplayName("The plan proposes what the policy is missing, and only forward")
    void planFollowsThePolicy() {
        SchemaObject orders = table(Map.of("every", "MONTH", "ahead", 2));
        SchemaObject existing = SchemaObject.of(SchemaObject.PARTITION,
                "orders/orders_" + LocalDate.now().format(
                        java.time.format.DateTimeFormatter.ofPattern("yyyy_MM")),
                "PARTITION OF orders FOR VALUES FROM ('x') TO ('y')",
                SchemaObject.facts("parent", "orders", "approxRows", 0L, "bytes", 0L));

        SchemaDiff.Result plan = SchemaDiff.compute(
                new SchemaModelService.Model("u", "m", 1L, "model", List.of(orders)),
                new SchemaFingerprint.Snapshot("target", "model", java.time.Instant.now(),
                        List.of(orders, existing)),
                "model", false);

        // Two of the three wanted periods are missing; the current one is there.
        assertEquals(2, plan.steps().size(), plan.steps().toString());
        assertTrue(plan.steps().stream()
                .allMatch(s -> ChangeStep.CREATE_PARTITION.equals(s.action())));
    }

    @Test
    @DisplayName("A partition's inherited columns and keys are never findings of their own")
    void partitionInternalsAreNotReported() {
        SchemaObject partition = SchemaObject.of(SchemaObject.PARTITION,
                "orders/orders_2026_05", "PARTITION OF orders FOR VALUES FROM ('a') TO ('b')",
                SchemaObject.facts("parent", "orders"));
        SchemaObject column = SchemaObject.of(SchemaObject.COLUMN, "orders_2026_05.amount",
                "numeric(12,2) NOT NULL", SchemaObject.facts("table", "orders_2026_05"));
        SchemaObject key = SchemaObject.of(SchemaObject.CONSTRAINT,
                "orders_2026_05.orders_pkey", "PRIMARY KEY (id, booked_at)",
                SchemaObject.facts("table", "orders_2026_05", "inherited", true));

        DriftReport.Result result = DriftReport.compare(
                "model", Map.of(),
                "live", Map.of(partition.key(), partition, column.key(), column,
                        key.key(), key),
                Set.of());

        /* One finding for the partition, not one per column, constraint and index. */
        assertEquals(1, result.findings().size(), result.findings().toString());
        assertEquals(SchemaObject.PARTITION, result.findings().get(0).kind());
    }

    @Test
    @DisplayName("A policy on a table that is not partitioned is refused with the reason")
    void policyOnAPlainTableIsRefused() {
        SchemaObject plain = SchemaObject.of(SchemaObject.TABLE, "orders", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", 0L, "bytes", 0L,
                        PartitionPolicy.FACT, Map.of("every", "MONTH", "ahead", 1)));
        SchemaDiff.Result plan = SchemaDiff.compute(
                new SchemaModelService.Model("u", "m", 1L, "model", List.of(plain)),
                new SchemaFingerprint.Snapshot("target", "model", java.time.Instant.now(),
                        List.of(plain)),
                "model", false);

        assertTrue(plan.steps().stream().anyMatch(s -> ChangeStep.REFUSED.equals(s.action())),
                plan.steps().toString());
    }
}
