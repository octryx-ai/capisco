package ai.octryx.capisco.datamanagement.modelling;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Keeps the partitions a policy promised, on a schedule. It only ever creates partitions, never
 * detaches or drops them.
 */
@Service
public class PartitionMaintenance {

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.InstanceRole instanceRole;

    /** Whether scheduled work belongs to this process. Every {@code @Scheduled} method here asks it. */
    private boolean runsJobs() {
        return instanceRole == null || instanceRole.runsJobs();
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.TaskLease taskLease;

    /**
     * Runs the work once across the cluster rather than once per pod, since all pods share the same
     * role configuration.
     */
    private void once(String task, long everySeconds, Runnable work) {
        if (!runsJobs()) {
            return;
        }
        if (taskLease == null) {
            work.run();
            return;
        }
        taskLease.runExclusively(task, everySeconds, work);
    }


    private static final Logger log = LoggerFactory.getLogger(PartitionMaintenance.class);

    private final SchemaModelService models;
    private final SchemaFingerprint fingerprints;
    private final DataSourceRepository dataSources;
    private final DirectQueryService queries;

    /** Off unless switched on, because this job writes DDL on a timer. */
    @Value("${app.modelling.partition-maintenance.enabled:false}")
    private boolean enabled;

    public PartitionMaintenance(SchemaModelService models, SchemaFingerprint fingerprints,
                                DataSourceRepository dataSources, DirectQueryService queries) {
        this.models = models;
        this.fingerprints = fingerprints;
        this.dataSources = dataSources;
        this.queries = queries;
    }

    /** Daily rather than monthly, so a failure is noticed long before an insert is rejected. */
    @Scheduled(cron = "${app.modelling.partition-maintenance.cron:0 20 3 * * *}")
    public void run() {
        once("PartitionMaintenance.run", 86400L, this::runNow);
    }

    /** The work itself. Called only by the pod that won the lease. */
    void runNow() {
        if (!enabled) {
            return;
        }
        Map<String, Object> result = maintain(false);
        if (((Number) result.get("created")).intValue() > 0) {
            log.info("Partition maintenance: {}", result.get("message"));
        }
    }

    /** @param dryRun report what is missing without creating it */
    public Map<String, Object> maintain(boolean dryRun) {
        List<Map<String, Object>> actions = new ArrayList<>();
        List<String> problems = new ArrayList<>();
        int created = 0;

        for (Map<String, Object> row : models.list(null)) {
            String uuid = String.valueOf(row.get("uuid"));
            SchemaModelService.Model model;
            DataSource source;
            SchemaFingerprint.Snapshot actual;
            try {
                model = models.require(uuid);
                source = dataSources.findById(model.dataSourceId()).orElse(null);
                if (source == null) {
                    continue;
                }
                actual = fingerprints.read(source, model.schema());
            } catch (RuntimeException e) {
                // One unreachable environment must not stop the others: the
                // table about to reject an insert is probably in a different one.
                problems.add(row.get("name") + ": " + e.getMessage());
                continue;
            }

            for (SchemaObject table : model.objects()) {
                if (!SchemaObject.TABLE.equals(table.kind())) {
                    continue;
                }
                PartitionPolicy policy;
                try {
                    policy = PartitionPolicy.of(table);
                } catch (IllegalArgumentException e) {
                    problems.add(e.getMessage());
                    continue;
                }
                if (policy == null || !Boolean.TRUE.equals(table.facts().get("partitioned"))) {
                    continue;
                }
                for (PartitionPolicy.Slot slot : policy.expected(table.name(), LocalDate.now())) {
                    String key = SchemaObject.PARTITION + ":"
                            + (table.name() + "/" + slot.name()).toLowerCase(Locale.ROOT);
                    if (actual.byKey().containsKey(key)) {
                        continue;
                    }
                    String sql = "CREATE TABLE IF NOT EXISTS " + quoted(model.schema()) + "."
                            + quoted(slot.name()) + " PARTITION OF " + quoted(model.schema())
                            + "." + quoted(table.name()) + " " + slot.bound();
                    Map<String, Object> action = new LinkedHashMap<>();
                    action.put("dataSource", source.getName());
                    action.put("table", table.name());
                    action.put("partition", slot.name());
                    action.put("statement", sql);
                    if (dryRun) {
                        action.put("outcome", "WOULD_CREATE");
                    } else {
                        try {
                            queries.update(source, sql);
                            action.put("outcome", "CREATED");
                            created++;
                        } catch (RuntimeException e) {
                            action.put("outcome", "FAILED");
                            action.put("error", e.getMessage());
                            problems.add(table.name() + "/" + slot.name() + ": " + e.getMessage());
                        }
                    }
                    actions.add(action);
                }
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dryRun", dryRun);
        out.put("created", created);
        out.put("actions", actions);
        out.put("problems", problems);
        out.put("message", message(dryRun, actions.size(), created, problems.size()));
        return out;
    }

    private static String message(boolean dryRun, int actions, int created, int problems) {
        String tail = problems == 0 ? "" : " " + problems + " could not be looked at or made -"
                + " see problems.";
        if (actions == 0) {
            return "Every policy is satisfied - nothing to create." + tail;
        }
        return dryRun
                ? actions + " partition(s) are missing against the policies. Nothing was created."
                        + tail
                : created + " partition(s) created." + tail;
    }

    private static String quoted(String identifier) {
        return identifier.matches("[a-z_][a-z0-9_]*") ? identifier : "\"" + identifier + "\"";
    }
}
