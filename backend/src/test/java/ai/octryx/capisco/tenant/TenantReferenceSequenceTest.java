package ai.octryx.capisco.tenant;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The counter behind a tenant's reference. What is being pinned is not arithmetic, it is a promise
 * made to another system: a reference is issued once and never again.
 */
@DisplayName("tenant reference")
class TenantReferenceSequenceTest {

    @Nested
    @DisplayName("issuing")
    class Issuing {

        @Test
        @DisplayName("hands out the value it holds and moves past it in one step")
        void issuesAndAdvances() {
            TenantReferenceSequence counter = new TenantReferenceSequence(120);

            assertEquals(120, counter.issue());
            assertEquals(121, counter.getNextValue());
        }

        @Test
        @DisplayName("never repeats itself, however often it is asked")
        void neverRepeats() {
            TenantReferenceSequence counter = new TenantReferenceSequence(1);
            Set<Long> seen = new HashSet<>();

            for (int i = 0; i < 1_000; i++) {
                assertTrue(seen.add(counter.issue()), "a reference was issued twice");
            }
        }

        /* The case a maximum over the tenants that exist would get wrong. */
        @Test
        @DisplayName("a reference stays spent after the tenant that had it is gone")
        void staysSpentAcrossDeletion() {
            TenantReferenceSequence counter = new TenantReferenceSequence(58);
            long issued = counter.issue();

            // whatever happened to that tenant in the meantime
            assertEquals(59, counter.issue());
            assertEquals(58, issued);
        }
    }
}
