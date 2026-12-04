package ai.octryx.capisco.datamanagement.modelling;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The types a schema defines itself, which a CREATE TABLE may depend on. */
class OwnTypesTest {

    private static SchemaObject type(String name, String kind, String definition) {
        return SchemaObject.of(SchemaObject.TYPE, name, definition,
                SchemaObject.facts("kind", kind));
    }

    private static SchemaDiff.Result plan(List<SchemaObject> model, List<SchemaObject> live) {
        return SchemaDiff.compute(
                new SchemaModelService.Model("u", "m", 1L, "model", model),
                new SchemaFingerprint.Snapshot("target", "model", Instant.now(), live),
                "model", false);
    }

    @Test
    @DisplayName("A type is created before the table that uses it")
    void typesComeFirst() {
        SchemaObject iban = type("iban", "domain",
                "CREATE DOMAIN model.iban AS character varying(34)");
        SchemaObject table = SchemaObject.of(SchemaObject.TABLE, "customer", "TABLE",
                SchemaObject.facts("partitioned", false, "approxRows", 0L, "bytes", 0L));
        SchemaObject column = SchemaObject.of(SchemaObject.COLUMN, "customer.main_iban",
                "iban NULL", SchemaObject.facts("table", "customer", "position", 1));

        SchemaDiff.Result result = plan(List.of(iban, table, column), List.of());

        /* The type must be created before the table that uses it. */
        assertEquals(ChangeStep.CREATE_TYPE, result.steps().get(0).action());
        assertTrue(result.steps().get(0).statements().get(0).contains("CREATE DOMAIN"));
        assertTrue(result.steps().stream()
                        .filter(s -> ChangeStep.CREATE_TABLE.equals(s.action()))
                        .findFirst().orElseThrow().ordinal() > result.steps().get(0).ordinal(),
                "the table has to come after the type it is declared with");
    }

    @Test
    @DisplayName("Adding a value to an enum is a step, and says it cannot be taken back")
    void enumGainsAValue() {
        SchemaObject before = type("channel", "enum",
                "CREATE TYPE model.channel AS ENUM ('WEB', 'APP')");
        SchemaObject after = type("channel", "enum",
                "CREATE TYPE model.channel AS ENUM ('WEB', 'APP', 'PHONE')");

        ChangeStep step = plan(List.of(after), List.of(before)).steps().get(0);

        assertEquals(ChangeStep.ALTER_TYPE, step.action());
        assertEquals(List.of("ALTER TYPE model.channel ADD VALUE 'PHONE'"), step.statements());
        assertTrue(step.warnings().stream().anyMatch(w -> w.contains("cannot be undone")),
                "there is no statement that removes an enum value: " + step.warnings());
    }

    @Test
    @DisplayName("Losing an enum value is refused - no statement removes one")
    void enumLosesAValue() {
        SchemaObject before = type("channel", "enum",
                "CREATE TYPE model.channel AS ENUM ('WEB', 'APP', 'PHONE')");
        SchemaObject after = type("channel", "enum",
                "CREATE TYPE model.channel AS ENUM ('WEB', 'APP')");

        ChangeStep step = plan(List.of(after), List.of(before)).steps().get(0);

        assertEquals(ChangeStep.REFUSED, step.action());
        assertEquals(StepClassifier.NOT_IN_PLACE, step.classification());
        assertTrue(step.statements().isEmpty(), "a refusal runs nothing");
        /* The refusal names the real cost: dropping the type drops every column using it. */
        assertTrue(step.warnings().stream()
                        .anyMatch(w -> w.contains("drops every column that uses it")),
                step.warnings().toString());
    }

    @Test
    @DisplayName("A redefined domain is refused, with both definitions shown")
    void domainChangeIsRefused() {
        SchemaObject before = type("iban", "domain",
                "CREATE DOMAIN model.iban AS character varying(34)");
        SchemaObject after = type("iban", "domain",
                "CREATE DOMAIN model.iban AS character varying(64) NOT NULL");

        ChangeStep step = plan(List.of(after), List.of(before)).steps().get(0);

        assertEquals(ChangeStep.REFUSED, step.action());
        assertTrue(step.warnings().stream().anyMatch(w -> w.startsWith("Here:")),
                "somebody has to be able to see what differs: " + step.warnings());
        assertTrue(step.warnings().stream().anyMatch(w -> w.startsWith("Wanted:")),
                step.warnings().toString());
    }

    @Test
    @DisplayName("An unchanged type produces nothing")
    void unchangedTypeIsQuiet() {
        SchemaObject iban = type("iban", "domain",
                "CREATE DOMAIN model.iban AS character varying(34)");
        assertTrue(plan(List.of(iban), List.of(iban)).empty());
    }

    @Test
    @DisplayName("A type the model does not have is not dropped, like everything else")
    void typesAreNotDroppedByDefault() {
        SchemaObject stray = type("legacy_code", "enum",
                "CREATE TYPE model.legacy_code AS ENUM ('A')");
        SchemaDiff.Result result = plan(List.of(), List.of(stray));

        assertTrue(result.steps().isEmpty(), result.steps().toString());
        assertFalse(result.notes().isEmpty(), "but it is reported as unclaimed");
    }

    @Test
    @DisplayName("Enum values are read in order and quoting survives")
    void enumValuesAreRead() {
        SchemaObject before = type("t", "enum", "CREATE TYPE model.t AS ENUM ('a')");
        SchemaObject after = type("t", "enum",
                "CREATE TYPE model.t AS ENUM ('a', 'it''s', 'b')");

        ChangeStep step = plan(List.of(after), List.of(before)).steps().get(0);

        // A doubled quote inside a label must survive into the statement.
        assertEquals(List.of("ALTER TYPE model.t ADD VALUE 'it''s'",
                        "ALTER TYPE model.t ADD VALUE 'b'"),
                step.statements());
    }

    @Test
    @DisplayName("The reverse of creating a type is dropping it")
    void reverseOfANewType() {
        SchemaObject iban = type("iban", "domain",
                "CREATE DOMAIN model.iban AS character varying(34)");
        SchemaDiff.Result forward = plan(List.of(iban), List.of());
        ReversePlan.Result back = ReversePlan.of(forward.steps(), Map.of(), "model");

        assertEquals(1, back.steps().size(), back.steps().toString());
        assertEquals(ReversePlan.NO_WAY_BACK, back.steps().get(0).verdict(),
                "no reverse is defined for a created type yet - and saying so is better than"
                        + " offering a DROP TYPE that would take columns with it");
    }
}
