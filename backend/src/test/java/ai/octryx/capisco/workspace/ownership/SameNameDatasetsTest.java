package ai.octryx.capisco.workspace.ownership;

import ai.octryx.capisco.workspace.OwnershipMigration;
import ai.octryx.capisco.workspace.OwnershipMigrationReport;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/** Names are unique per owner: two workspaces may each have a dataset "Customers". */
class SameNameDatasetsTest {

    private OwnershipTestDb db;
    private long retail;
    private long banking;
    private long source;

    @BeforeEach
    void setUp() {
        db = new OwnershipTestDb();
        retail = db.workspace("retail");
        banking = db.workspace("banking");
        source = db.datasource("Demo database");
        db.ownership.assign(OwnedKind.DATA_SOURCE, String.valueOf(source), retail, "admin");
        db.ownership.assign(OwnedKind.DATA_SOURCE, String.valueOf(source), banking, "admin");
        OwnershipTestDb.signIn("admin", "ADMIN");
        db.jdbc.execute("ALTER TABLE datasets ADD CONSTRAINT uk_dataset_name UNIQUE (name)");
        new OwnershipMigration(db.jdbc, db.ownership, db.usages, new OwnershipMigrationReport(db.jdbc)).run(null);
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("The second workspace may create its own \"Customers\"; a second one in the same workspace is refused")
    void namesAreUniquePerWorkspace() {
        var sourceRef = List.of(new ReferenceScanner.Reference(OwnedKind.DATA_SOURCE, String.valueOf(source), false));
        assertEquals(retail, db.guard.ownerForNew(OwnedKind.DATASET, "Customers", retail, false, sourceRef));
        long first = db.dataset("Customers", retail, source);

        assertEquals(banking, db.guard.ownerForNew(OwnedKind.DATASET, "Customers", banking, false, sourceRef));
        long second = db.dataset("Customers", banking, source);

        WorkspaceRuleViolation clash = assertThrows(WorkspaceRuleViolation.class, () ->
                db.guard.ownerForNew(OwnedKind.DATASET, "Customers", retail, false, sourceRef));
        assertEquals("nameTaken", clash.code());
        assertEquals(Optional.of(first), db.ownership.resolveName(OwnedKind.DATASET, "Customers", retail));
        assertEquals(Optional.of(second), db.ownership.resolveName(OwnedKind.DATASET, "Customers", banking));
    }

    @Test
    @DisplayName("The migration drops the installation-wide unique name the old schema had")
    void oldUniqueNameIsGone() {
        db.dataset("Customers", retail, source);
        assertDoesNotThrow(() -> db.dataset("Customers", banking, source));
    }
}
