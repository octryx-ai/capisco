package ai.octryx.capisco.datamanagement.modelling;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Cases a naive planner gets wrong. */
class SchemaDiffTest {

    // ------------------------------------------------------------ inheritance

    @Test
    @DisplayName("A partition is not planned as if it had columns of its own")
    void partitionColumnsAreNotPlanned() {
        List<SchemaObject> model = new ArrayList<>();
        model.add(table("orders", true, "RANGE (booked_at)"));
        model.add(partition("orders", "orders_2026_07"));
        model.add(column("orders", "id", "bigint NOT NULL"));
        model.add(column("orders_2026_07", "id", "bigint NOT NULL"));

        SchemaDiff.Result plan = plan(model, List.of(table("orders", true, "RANGE (booked_at)"),
                partition("orders", "orders_2026_07"), column("orders", "id",
                        "bigint NOT NULL")));

        /* The partition already has its parent's column, so no ADD COLUMN is planned. */
        assertTrue(plan.steps().stream().noneMatch(s -> s.objectKey().contains("orders_2026_07")),
                "the partition's inherited column must not be planned: " + plan.steps());
    }

    @Test
    @DisplayName("A constraint a partition inherits comes with the parent, not as a step")
    void inheritedConstraintsAreNotPlanned() {
        SchemaObject inherited = SchemaObject.of(SchemaObject.CONSTRAINT,
                "orders_2026_07.orders_pkey", "PRIMARY KEY (id, booked_at)",
                SchemaObject.facts("table", "orders_2026_07", "type", "p", "inherited", true));
        SchemaObject own = SchemaObject.of(SchemaObject.CONSTRAINT, "customer.customer_pkey",
                "PRIMARY KEY (id)",
                SchemaObject.facts("table", "customer", "type", "p", "inherited", false));

        SchemaDiff.Result plan = plan(List.of(table("customer", false, null), inherited, own),
                List.of(table("customer", false, null)));

        assertEquals(1, plan.steps().stream()
                .filter(s -> ChangeStep.ADD_CONSTRAINT.equals(s.action())).count(),
                "only the constraint that is not inherited is planned");
    }

    // ------------------------------------------------------------------ order

    @Test
    @DisplayName("A sequence is created before its table and owned after it")
    void sequenceOrder() {
        SchemaObject sequence = SchemaObject.of(SchemaObject.SEQUENCE, "customer_id_seq",
                "bigint START 1 INCREMENT 1 MINVALUE 1 MAXVALUE 9 NO CYCLE",
                SchemaObject.facts("ownedTable", "customer", "ownedColumn", "id"));
        SchemaDiff.Result plan = plan(List.of(sequence, table("customer", false, null),
                column("customer", "id", "bigint NOT NULL DEFAULT nextval('customer_id_seq')")),
                List.of());

        int created = ordinalOf(plan, ChangeStep.CREATE_SEQUENCE);
        int table = ordinalOf(plan, ChangeStep.CREATE_TABLE);
        int owned = ordinalOf(plan, ChangeStep.OWN_SEQUENCE);
        assertTrue(created < table, "the default names the sequence, so it must exist first");
        assertTrue(table < owned, "OWNED BY names the table, so the table must exist first");
    }

    @Test
    @DisplayName("The sequence statement is one Postgres would accept back")
    void sequenceStatementIsValidSql() {
        SchemaObject sequence = SchemaObject.of(SchemaObject.SEQUENCE, "s",
                "bigint START 1 INCREMENT 1 MINVALUE 1 MAXVALUE 9 NO CYCLE", Map.of());
        String sql = plan(List.of(sequence), List.of()).steps().get(0).statements().get(0);
        // The sequence definition must be valid SQL, not MIN/MAX shorthand.
        assertTrue(sql.contains("MINVALUE") && sql.contains("MAXVALUE"), sql);
        assertFalse(sql.matches(".*\\bMIN\\s.*"), sql);
    }

    // ------------------------------------------------------------- removals

    @Test
    @DisplayName("An object the model does not have is left alone unless asked")
    void nothingIsDroppedByDefault() {
        List<SchemaObject> live = List.of(table("customer", false, null),
                column("customer", "scratch", "text NULL"));
        SchemaDiff.Result plan = plan(List.of(table("customer", false, null)), live);

        assertTrue(plan.steps().isEmpty(), "no step at all: " + plan.steps());
        assertFalse(plan.notes().isEmpty(), "but it has to be said out loud");
        assertTrue(plan.notes().get(0).contains("left alone"), plan.notes().get(0));
    }

    @Test
    @DisplayName("A dropped column is irreversible and needs its name typed")
    void dropsAreConfirmedByName() {
        List<SchemaObject> live = List.of(table("customer", false, null),
                column("customer", "scratch", "text NULL"));
        SchemaDiff.Result plan = SchemaDiff.compute(
                model(List.of(table("customer", false, null))), snapshot(live), "model", true);

        ChangeStep drop = plan.steps().stream()
                .filter(s -> ChangeStep.DROP_COLUMN.equals(s.action())).findFirst().orElseThrow();
        assertEquals(StepClassifier.IRREVERSIBLE, drop.classification());
        assertTrue(drop.destructive());
        assertEquals("customer.scratch", drop.confirmBy());
    }

    // ------------------------------------------------------------- refusals

    @Test
    @DisplayName("Turning a populated table into a partitioned one is refused, not attempted")
    void repartitioningIsRefused() {
        SchemaObject plain = SchemaObject.of(SchemaObject.TABLE, "orders", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", 4_000_000_000L,
                        "bytes", 4_600_000_000_000L));
        SchemaDiff.Result plan = plan(List.of(table("orders", true, "RANGE (booked_at)")),
                List.of(plain));

        ChangeStep refusal = plan.steps().stream()
                .filter(s -> ChangeStep.REFUSED.equals(s.action())).findFirst().orElseThrow();
        assertEquals(StepClassifier.NOT_IN_PLACE, refusal.classification());
        assertTrue(refusal.statements().isEmpty(), "a refusal runs nothing");
        assertTrue(refusal.warnings().stream().anyMatch(w -> w.contains("batches")),
                "it has to say what doing it would actually involve: " + refusal.warnings());
    }

    // ----------------------------------------------------------------- cost

    @Test
    @DisplayName("A type change that rewrites says so, with the size in front of it")
    void rewriteIsNamedWithItsSize() {
        SchemaObject wanted = column("customer", "amount", "numeric(12,2) NOT NULL");
        SchemaObject have = column("customer", "amount", "bigint NOT NULL");
        SchemaObject table = SchemaObject.of(SchemaObject.TABLE, "customer", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", 1_000_000L,
                        "bytes", 4_600_000_000_000L));

        SchemaDiff.Result plan = plan(List.of(table, wanted), List.of(table, have));
        ChangeStep step = plan.steps().get(0);

        assertEquals(StepClassifier.REWRITE, step.classification());
        String reading = String.valueOf(step.asMap().get("cost"));
        assertTrue(reading.contains("1,000,000 rows"), reading);
        assertTrue(reading.contains("TB"), "the number that stops somebody: " + reading);
    }

    @Test
    @DisplayName("A narrowing is called out even when the type names differ")
    void narrowingAcrossTypeNames() {
        SchemaObject table = SchemaObject.of(SchemaObject.TABLE, "customer", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", 500L, "bytes", 1000L));
        SchemaDiff.Result plan = plan(
                List.of(table, column("customer", "country", "character(2) NULL")),
                List.of(table, column("customer", "country", "character varying(8) NULL")));

        /* varchar(8) to char(2) is a narrowing even though the type names differ. */
        assertTrue(plan.steps().get(0).warnings().stream()
                        .anyMatch(w -> w.contains("narrowing")),
                plan.steps().get(0).warnings().toString());
    }

    @Test
    @DisplayName("A concurrent index is not called blocking")
    void concurrentIndexIsNotLocking() {
        SchemaObject table = SchemaObject.of(SchemaObject.TABLE, "customer", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", 500L, "bytes", 1000L));
        SchemaObject index = SchemaObject.of(SchemaObject.INDEX, "ix_country",
                "CREATE INDEX ix_country ON model.customer USING btree (country)",
                SchemaObject.facts("table", "customer", "inherited", false));

        ChangeStep step = plan(List.of(table, index), List.of(table)).steps().get(0);

        assertTrue(step.statements().get(0).contains("CONCURRENTLY"), step.statements().get(0));
        assertEquals(StepClassifier.SCAN, step.classification(),
                "it costs a scan and costs nothing in availability - saying LOCKING here"
                        + " contradicted the step's own warning");
    }

    @Test
    @DisplayName("On an empty table the plain form is used, and it is instant")
    void emptyTableGetsThePlainForm() {
        SchemaObject table = SchemaObject.of(SchemaObject.TABLE, "customer", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", 0L, "bytes", 0L));
        SchemaObject index = SchemaObject.of(SchemaObject.INDEX, "ix_country",
                "CREATE INDEX ix_country ON model.customer USING btree (country)",
                SchemaObject.facts("table", "customer", "inherited", false));

        ChangeStep step = plan(List.of(table, index), List.of(table)).steps().get(0);
        assertFalse(step.statements().get(0).contains("CONCURRENTLY"),
                "nothing to scan and nobody to block");
        assertEquals(StepClassifier.INSTANT, step.classification());
    }

    // --------------------------------------------------------- safe forms

    @Test
    @DisplayName("A foreign key on a populated table is added unvalidated, then validated")
    void foreignKeyIsAddedTheSafeWay() {
        SchemaObject table = SchemaObject.of(SchemaObject.TABLE, "orders", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", 5000L, "bytes", 1000L));
        SchemaObject fk = SchemaObject.of(SchemaObject.CONSTRAINT, "orders.orders_customer_fkey",
                "FOREIGN KEY (customer) REFERENCES customer(id)",
                SchemaObject.facts("table", "orders", "type", "f", "inherited", false));

        ChangeStep step = plan(List.of(table, fk), List.of(table)).steps().get(0);

        assertEquals(2, step.statements().size(), step.statements().toString());
        assertTrue(step.statements().get(0).endsWith("NOT VALID"), step.statements().get(0));
        assertTrue(step.statements().get(1).contains("VALIDATE CONSTRAINT"),
                step.statements().get(1));
        assertEquals(StepClassifier.SCAN, step.classification());
    }

    @Test
    @DisplayName("NOT NULL without a default on a populated table is refused in words")
    void notNullWithoutDefaultIsCalledOut() {
        SchemaObject table = SchemaObject.of(SchemaObject.TABLE, "customer", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", 500L, "bytes", 1000L));
        SchemaDiff.Result plan = plan(
                List.of(table, column("customer", "country", "character(2) NOT NULL")),
                List.of(table));

        ChangeStep step = plan.steps().get(0);
        assertTrue(step.warnings().stream().anyMatch(w -> w.contains("cannot be added")),
                "this statement fails outright, and after taking the lock: " + step.warnings());
    }

    // --------------------------------------------------------- the plan itself

    @Test
    @DisplayName("The plan names the search path its statements are written for")
    void planCarriesItsSearchPath() {
        SchemaDiff.Result plan = plan(List.of(table("customer", false, null)), List.of());
        assertNotNull(plan.searchPath());
        assertTrue(plan.searchPath().startsWith("model"), plan.searchPath());
    }

    @Test
    @DisplayName("A schema that already matches produces no steps at all")
    void matchingProducesNothing() {
        List<SchemaObject> both = List.of(table("customer", false, null),
                column("customer", "id", "bigint NOT NULL"));
        assertTrue(plan(both, both).empty());
    }

    // ------------------------------------------------------------- fixtures

    private static SchemaDiff.Result plan(List<SchemaObject> model, List<SchemaObject> live) {
        return SchemaDiff.compute(model(model), snapshot(live), "model", false);
    }

    private static SchemaModelService.Model model(List<SchemaObject> objects) {
        return new SchemaModelService.Model("uuid", "Test model", 1L, "model", objects);
    }

    private static SchemaFingerprint.Snapshot snapshot(List<SchemaObject> objects) {
        return new SchemaFingerprint.Snapshot("target", "model", Instant.now(), objects);
    }

    private static SchemaObject table(String name, boolean partitioned, String key) {
        return SchemaObject.of(SchemaObject.TABLE, name,
                partitioned ? "PARTITIONED BY " + key : "TABLE",
                SchemaObject.facts("partitioned", partitioned, "partitionKey", key,
                        "approxRows", 0L, "bytes", 0L));
    }

    private static SchemaObject partition(String parent, String leaf) {
        return SchemaObject.of(SchemaObject.PARTITION, parent + "/" + leaf,
                "PARTITION OF " + parent + " FOR VALUES FROM ('2026-07-01') TO ('2026-08-01')",
                SchemaObject.facts("parent", parent, "approxRows", 0L, "bytes", 0L));
    }

    private static SchemaObject column(String table, String name, String definition) {
        return SchemaObject.of(SchemaObject.COLUMN, table + "." + name, definition,
                SchemaObject.facts("table", table, "position", 1));
    }

    private static int ordinalOf(SchemaDiff.Result plan, String action) {
        return plan.steps().stream().filter(s -> action.equals(s.action()))
                .findFirst().orElseThrow(() -> new AssertionError("no " + action + " step in "
                        + plan.steps())).ordinal();
    }

    // --------------------------------------------------------------- drift

    @Test
    @DisplayName("An object nothing claims is reported, and acknowledging it takes it off")
    void unclaimedIsTheVerdictThatMatters() {
        SchemaObject ours = SchemaObject.of(SchemaObject.FUNCTION, "f()", "body one", Map.of());
        SchemaObject theirs = SchemaObject.of(SchemaObject.FUNCTION, "secret()", "body two",
                Map.of());

        DriftReport.Result before = DriftReport.compare("model",
                Map.of(ours.key(), ours), "live",
                Map.of(ours.key(), ours, theirs.key(), theirs), Set.of());
        assertEquals(1, before.findings().size());
        assertEquals(DriftReport.UNCLAIMED, before.findings().get(0).verdict());

        DriftReport.Result after = DriftReport.compare("model",
                Map.of(ours.key(), ours), "live",
                Map.of(ours.key(), ours, theirs.key(), theirs), Set.of(theirs.key()));
        assertTrue(after.same(), "acknowledged, so it is not asked about again");
    }
}
