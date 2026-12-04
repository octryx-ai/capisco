package ai.octryx.capisco.housekeeping;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Checks three claims separately: each seal is intact, the seals form a chain, and the surviving trail hangs off the newest seal.
 * Tamper-evident, not tamper-proof: someone with database write access can still forge a consistent chain.
 */
@Component
public class AuditSealCheck {

    private final AuditSealRepository seals;

    public AuditSealCheck(AuditSealRepository seals) {
        this.seals = seals;
    }

    /**
     * @param oldestSurvivingPrevHash the {@code prev_hash} of the oldest audit entry that is
     *                                still there, or null when the trail is empty or predates
     *                                the chain
     */
    public Map<String, Object> check(String oldestSurvivingPrevHash) {
        List<AuditSeal> all = seals.findAllByOrderByIdAsc();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("seals", all.size());

        if (all.isEmpty()) {
            // Nothing was ever shortened. The chain stands on its own.
            out.put("intact", true);
            out.put("shortened", false);
            return out;
        }

        List<Map<String, Object>> problems = new ArrayList<>();
        String expectedPredecessor = null;
        long removedTotal = 0;

        for (AuditSeal seal : all) {
            if (!AuditChainRule.hash(seal.fingerprintSource()).equals(seal.getSealHash())) {
                problems.add(problem(seal.getId(),
                        "the seal does not match its own contents"));
            }
            if (expectedPredecessor != null
                    && !expectedPredecessor.equals(seal.getPrevSealHash())) {
                problems.add(problem(seal.getId(),
                        "this seal does not follow the one before it - a seal is missing"));
            }
            expectedPredecessor = seal.getSealHash();
            removedTotal += seal.getRemovedCount();
        }

        AuditSeal newest = all.get(all.size() - 1);
        /*
         * Only checkable when both sides exist. An installation whose remaining
         * entries all predate the chain has no prev_hash to join on, and
         * reporting that as a break would cry wolf on the one check that has to
         * be believed.
         */
        if (oldestSurvivingPrevHash != null && newest.getLastRemovedHash() != null
                && !oldestSurvivingPrevHash.equals(newest.getLastRemovedHash())) {
            problems.add(problem(newest.getId(),
                    "the oldest remaining entry does not follow the newest seal"
                            + " - entries were removed that nothing accounts for"));
        }

        out.put("intact", problems.isEmpty());
        out.put("shortened", true);
        out.put("removedUnderSeal", removedTotal);
        out.put("newestSealAt", newest.getSealedAt());
        if (!problems.isEmpty()) {
            out.put("problems", problems);
        }
        return out;
    }

    /*
     * Not Map.of. A seal that has not been written yet has no id, and Map.of
     * throws on a null value - so the report would fail exactly when it had a
     * problem to report, which is the one moment it must not.
     */
    private static Map<String, Object> problem(Long sealId, String what) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("sealId", sealId);
        entry.put("problem", what);
        return entry;
    }
}
