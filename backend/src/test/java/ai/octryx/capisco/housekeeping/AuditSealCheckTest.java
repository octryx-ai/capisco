package ai.octryx.capisco.housekeeping;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Shortening the audit trail, and being caught when it happens unsealed; arithmetic over hashes, no database. */
class AuditSealCheckTest {

    @Test
    @DisplayName("Never shortened: the trail stands on its own")
    void withoutSealsTheTrailIsIntact() {
        Map<String, Object> result = check(List.of()).check("whatever-hangs-here");

        assertEquals(true, result.get("intact"));
        assertEquals(false, result.get("shortened"));
        assertEquals(0, result.get("seals"));
    }

    @Test
    @DisplayName("Sealed removal: what is left hangs off the seal, and that verifies")
    void aSealedRemovalVerifies() {
        AuditSeal seal = seal(1L, 100L, 100, "hash-of-entry-100", null);

        Map<String, Object> result = check(List.of(seal)).check("hash-of-entry-100");

        assertEquals(true, result.get("intact"), result.toString());
        assertEquals(true, result.get("shortened"));
        assertEquals(100L, result.get("removedUnderSeal"));
    }

    @Test
    @DisplayName("THE case: entries removed without a seal are caught")
    void anUnsealedRemovalIsCaught() {
        // A seal says the trail was cut after entry 100. Somebody then removed
        // more, so what survives hangs off entry 250 - and nothing accounts for
        // the difference.
        AuditSeal seal = seal(1L, 100L, 100, "hash-of-entry-100", null);

        Map<String, Object> result = check(List.of(seal)).check("hash-of-entry-250");

        assertEquals(false, result.get("intact"), result.toString());
        assertTrue(problems(result).contains("does not follow the newest seal"),
                "the reason should name the join: " + problems(result));
    }

    @Test
    @DisplayName("A seal somebody edited no longer matches its own contents")
    void anAlteredSealIsCaught() {
        AuditSeal seal = seal(1L, 100L, 100, "hash-of-entry-100", null);
        // The count is talked down; the stored hash still attests the old one.
        seal.setSealHash(AuditChainRule.hash(seal.fingerprintSource()));
        AuditSeal edited = seal(1L, 100L, 7, "hash-of-entry-100", null);
        edited.setSealHash(seal.getSealHash());

        Map<String, Object> result = check(List.of(edited)).check("hash-of-entry-100");

        assertEquals(false, result.get("intact"), result.toString());
        assertTrue(problems(result).contains("does not match its own contents"),
                problems(result));
    }

    @Test
    @DisplayName("A seal removed from the middle leaves the next one pointing at nothing")
    void aMissingSealIsCaught() {
        AuditSeal first = seal(1L, 100L, 100, "hash-100", null);
        AuditSeal second = seal(101L, 200L, 100, "hash-200", first.getSealHash());
        AuditSeal third = seal(201L, 300L, 100, "hash-300", second.getSealHash());

        // The middle one is dropped, exactly as deleting its rows would.
        Map<String, Object> result = check(List.of(first, third)).check("hash-300");

        assertEquals(false, result.get("intact"), result.toString());
        assertTrue(problems(result).contains("a seal is missing"), problems(result));
    }

    @Test
    @DisplayName("Entries older than the chain have no hash to join on - not reported as a break")
    void anUnchainableTrailIsNotCriedWolfOver() {
        // Nothing to join with: the surviving entries predate the chain, so
        // there is no prev_hash. Reporting that as tampering would train
        // everybody to ignore the one check that has to be believed.
        AuditSeal seal = seal(1L, 100L, 100, "hash-of-entry-100", null);

        Map<String, Object> result = check(List.of(seal)).check(null);

        assertEquals(true, result.get("intact"), result.toString());
    }

    @Test
    @DisplayName("Seals chain: each names the one before it")
    void sealsThemselvesFormAChain() {
        AuditSeal first = seal(1L, 100L, 100, "hash-100", null);
        AuditSeal second = seal(101L, 200L, 50, "hash-200", first.getSealHash());

        Map<String, Object> result = check(List.of(first, second)).check("hash-200");

        assertEquals(true, result.get("intact"), result.toString());
        assertEquals(150L, result.get("removedUnderSeal"));
        assertFalse(result.containsKey("problems"));
    }

    // ---------------------------------------------------------------- helpers

    private static String problems(Map<String, Object> result) {
        return String.valueOf(result.get("problems"));
    }

    /** A seal that is internally consistent, the way the rule writes them. */
    private static AuditSeal seal(Long fromId, Long toId, long count, String lastRemovedHash,
                                  String prevSealHash) {
        AuditSeal seal = new AuditSeal("test", fromId, toId,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-02-01T00:00:00Z"),
                count, lastRemovedHash, "content-" + fromId + "-" + toId, prevSealHash);
        seal.setSealHash(AuditChainRule.hash(seal.fingerprintSource()));
        return seal;
    }

    /**
     * The check over a fixed list of seals.
     *
     * <p>A proxy rather than a stub class: JpaRepository carries a few dozen
     * methods and this test needs two of them.
     */
    private static AuditSealCheck check(List<AuditSeal> seals) {
        List<AuditSeal> copy = new ArrayList<>(seals);
        AuditSealRepository repository = (AuditSealRepository) Proxy.newProxyInstance(
                AuditSealRepository.class.getClassLoader(),
                new Class<?>[]{AuditSealRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findAllByOrderByIdAsc" -> copy;
                    case "findFirstByOrderByIdDesc" -> copy.isEmpty()
                            ? Optional.empty() : Optional.of(copy.get(copy.size() - 1));
                    default -> throw new UnsupportedOperationException(method.getName());
                });
        return new AuditSealCheck(repository);
    }
}
