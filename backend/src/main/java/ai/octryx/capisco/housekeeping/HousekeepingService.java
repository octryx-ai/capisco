package ai.octryx.capisco.housekeeping;

import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.instance.TaskLease;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * The one place that knows what gets thrown away and when, as a readable list of rules with their last run.
 * It deletes on its own as a worker job; new or changed rules are guarded by {@link HousekeepingPolicy#isDryRun()}.
 */
@Service
public class HousekeepingService {

    private static final Logger log = LoggerFactory.getLogger(HousekeepingService.class);

    /** How long a record of a run is itself kept. It is not exempt from the idea. */
    private static final int RUN_HISTORY_DAYS = 180;

    private final List<HousekeepingRule> builtIn;
    private final HousekeepingPolicyRepository policies;
    private final HousekeepingRunRepository runs;

    @Autowired(required = false)
    private InstanceRole instanceRole;

    @Autowired(required = false)
    private TaskLease taskLease;

    @Autowired(required = false)
    private DatasetRetentionService datasetRules;

    public HousekeepingService(List<HousekeepingRule> rules,
                               HousekeepingPolicyRepository policies,
                               HousekeepingRunRepository runs) {
        // Stable order, so the overview and nightly logs stay comparable.
        this.builtIn = rules.stream()
                .sorted(Comparator.comparing(HousekeepingRule::id))
                .toList();
        this.policies = policies;
        this.runs = runs;
    }

    /** The built-in rules and the authored ones, asked freshly so new authored rules need no restart. */
    private List<HousekeepingRule> rules() {
        if (datasetRules == null) {
            return builtIn;
        }
        List<HousekeepingRule> all = new ArrayList<>(builtIn);
        all.addAll(datasetRules.asRules());
        return all;
    }

    /* ------------------------------------------------------------ the rules */

    /** Every rule, with what it is set to and what it did last. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> overview() {
        Map<String, HousekeepingPolicy> saved = policies.findAll().stream()
                .collect(Collectors.toMap(HousekeepingPolicy::getRuleId, Function.identity()));
        Map<String, HousekeepingRun> last = runs.latestPerRule().stream()
                .collect(Collectors.toMap(HousekeepingRun::getRuleId, Function.identity(),
                        (a, b) -> a.getRanAt().isAfter(b.getRanAt()) ? a : b));

        List<Map<String, Object>> out = new ArrayList<>();
        for (HousekeepingRule rule : rules()) {
            Map<String, Object> row = new LinkedHashMap<>();
            HousekeepingPolicy policy = saved.get(rule.id());
            int keep = policy == null ? rule.defaultKeep() : policy.getKeepAmount();

            row.put("id", rule.id());
            row.put("scope", rule.scope().name());
            row.put("title", rule.title());
            row.put("explains", rule.explains());
            row.put("unit", rule.unit().name());
            row.put("keep", keep);
            row.put("defaultKeep", rule.defaultKeep());
            row.put("minimumKeep", rule.minimumKeep());
            row.put("configured", policy != null);
            row.put("enabled", policy == null ? rule.enabledByDefault() : policy.isEnabled());
            row.put("dryRun", policy == null ? rule.dryRunByDefault() : policy.isDryRun());
            row.put("available", rule.available());

            if (policy != null) {
                row.put("updatedAt", policy.getUpdatedAt());
                row.put("updatedBy", policy.getUpdatedBy());
            }
            HousekeepingRun run = last.get(rule.id());
            if (run != null) {
                row.put("lastRun", Map.of(
                        "at", run.getRanAt(),
                        "matched", run.getMatched(),
                        "removed", run.getRemoved(),
                        "dryRun", run.isDryRun(),
                        "problem", Optional.ofNullable(run.getProblem()).orElse("")));
            }
            out.add(row);
        }
        return out;
    }

    /** What one rule would remove at a given setting, right now, as a row count. */
    @Transactional(readOnly = true)
    public Map<String, Object> preview(String ruleId, int keep) {
        HousekeepingRule rule = require(ruleId);
        if (!rule.available()) {
            return Map.of("id", ruleId, "available", false);
        }
        int effective = Math.max(keep, rule.minimumKeep());
        return Map.of(
                "id", ruleId,
                "available", true,
                "keep", effective,
                "belowMinimum", keep < rule.minimumKeep(),
                "wouldRemove", rule.wouldRemove(effective));
    }

    /** Change what a rule keeps. */
    @Transactional
    public Map<String, Object> decide(String ruleId, Integer keep, Boolean enabled,
                                      Boolean dryRun, String actor) {
        HousekeepingRule rule = require(ruleId);
        // An authored rule keeps its own settings, so the change lands on the rule, not the policy table.
        if (rule instanceof DatasetHousekeepingRule dataset) {
            if (keep != null && keep < rule.minimumKeep()) {
                throw new IllegalArgumentException(
                        "'" + rule.title() + "' keeps at least " + rule.minimumKeep()
                                + " days - it deletes from a database the platform did not"
                                + " create.");
            }
            datasetRules.decide(dataset.definition().getUuid(), keep, enabled, dryRun, actor);
            return Map.of("id", ruleId, "scope", "DATASET");
        }
        HousekeepingPolicy policy = policies.findById(ruleId).orElse(null);
        if (policy == null) {
            policy = new HousekeepingPolicy(ruleId, rule.defaultKeep(), true, false, actor);
        }
        if (keep != null) {
            if (keep < rule.minimumKeep()) {
                throw new IllegalArgumentException(
                        "'" + rule.title() + "' keeps at least " + rule.minimumKeep() + " "
                                + rule.unit().name().toLowerCase() + " - " + keep
                                + " would throw away what just happened.");
            }
            policy.setKeepAmount(keep);
        }
        if (enabled != null) {
            policy.setEnabled(enabled);
        }
        if (dryRun != null) {
            policy.setDryRun(dryRun);
        }
        policy.setUpdatedAt(LocalDateTime.now());
        policy.setUpdatedBy(actor);
        policies.save(policy);

        return Map.of("id", ruleId, "keep", policy.getKeepAmount(),
                "enabled", policy.isEnabled(), "dryRun", policy.isDryRun());
    }

    private HousekeepingRule require(String ruleId) {
        return rules().stream().filter(r -> r.id().equals(ruleId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "No housekeeping rule called '" + ruleId + "'."));
    }

    /* ---------------------------------------------------------- the running */

    /** Nightly at 03:45, off the round hours other sweeps use. Kept flat: the cluster guard test reads its opening lines. */
    @Scheduled(cron = "${app.housekeeping.cron:0 45 3 * * *}")
    public void nightly() {
        if (!runsJobs()) return;
        if (taskLease != null) taskLease.runExclusively("housekeeping.nightly", 3600L, this::runAll);
        else runAll();
    }

    /** True on a WORKER or a BOTH, and on any installation without roles. */
    private boolean runsJobs() {
        return instanceRole == null || instanceRole.runsJobs();
    }

    /** Every enabled rule, each on its own. Called by the timer and by hand. */
    public List<Map<String, Object>> runAll() {
        List<Map<String, Object>> report = new ArrayList<>();
        for (HousekeepingRule rule : rules()) {
            report.add(runOne(rule));
        }
        purgeOwnHistory();
        return report;
    }

    /** One rule, by id, on demand. */
    public Map<String, Object> runOne(String ruleId) {
        return runOne(require(ruleId));
    }

    // One rule's failure is its own, so the rules after it still run.
    private Map<String, Object> runOne(HousekeepingRule rule) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", rule.id());

        HousekeepingPolicy policy = policies.findById(rule.id()).orElse(null);
        int keep = policy == null ? rule.defaultKeep() : policy.getKeepAmount();
        boolean enabled = policy == null ? rule.enabledByDefault() : policy.isEnabled();
        boolean dry = policy == null ? rule.dryRunByDefault() : policy.isDryRun();

        if (!rule.available()) {
            result.put("skipped", "not present in this installation");
            return result;
        }
        if (!enabled) {
            result.put("skipped", "switched off");
            return result;
        }

        try {
            long matched = rule.wouldRemove(keep);
            long removed = dry || matched == 0 ? 0 : rule.remove(keep);
            runs.save(new HousekeepingRun(rule.id(), whoAmI(), keep, matched, removed, dry, null));

            result.put("keep", keep);
            result.put("matched", matched);
            result.put("removed", removed);
            result.put("dryRun", dry);

            // Always logged, the zero too: silence and not running look the same.
            log.info("Housekeeping '{}' keeping {}: {} matched, {} removed{}",
                    rule.id(), keep, matched, removed, dry ? " (reporting only)" : "");
        } catch (RuntimeException e) {
            runs.save(new HousekeepingRun(rule.id(), whoAmI(), keep, 0, 0, dry,
                    trim(e.getMessage())));
            result.put("problem", e.getMessage());
            log.warn("Housekeeping '{}' failed: {}", rule.id(), e.getMessage());
        }
        return result;
    }

    private void purgeOwnHistory() {
        try {
            runs.deleteByRanAtBefore(LocalDateTime.now().minusDays(RUN_HISTORY_DAYS));
        } catch (RuntimeException e) {
            log.warn("Could not shorten the housekeeping history: {}", e.getMessage());
        }
    }

    /** The newest runs across every rule, for the screen. */
    @Transactional(readOnly = true)
    public List<HousekeepingRun> history(int limit) {
        return runs.findByOrderByRanAtDesc(PageRequest.of(0, Math.min(Math.max(limit, 1), 500)));
    }

    private String whoAmI() {
        return instanceRole == null ? "single" : instanceRole.id();
    }

    private static String trim(String message) {
        if (message == null) {
            return "failed without a message";
        }
        return message.length() <= 500 ? message : message.substring(0, 497) + "...";
    }
}
