package ai.octryx.capisco.datamanagement.modelling;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Works out, stores, reviews and applies change plans for a schema model. */
@RestController
@RequestMapping("/api/schema-models")
@PreAuthorize("hasRole('ADMIN')")
public class SchemaPlanController {

    private final SchemaFingerprint fingerprints;
    private final SchemaModelService models;
    private final DataSourceRepository dataSources;
    private final PlanStore plans;
    private final PlanExecutor executor;
    private final PartitionMaintenance partitions;
    private final ChangeImpact impact;

    public SchemaPlanController(SchemaFingerprint fingerprints, SchemaModelService models,
                                DataSourceRepository dataSources, PlanStore plans,
                                PlanExecutor executor, PartitionMaintenance partitions,
                                ChangeImpact impact) {
        this.fingerprints = fingerprints;
        this.models = models;
        this.dataSources = dataSources;
        this.plans = plans;
        this.executor = executor;
        this.partitions = partitions;
        this.impact = impact;
    }

    /** What it would take to make an environment match the model, without doing any of it. */
    @GetMapping("/{uuid}/plan")
    public Map<String, Object> plan(@PathVariable("uuid") String uuid,
                                    @RequestParam(name = "dataSourceId", required = false)
                                    Long dataSourceId,
                                    @RequestParam(name = "schema", required = false) String schema,
                                    @RequestParam(name = "includeDrops", defaultValue = "false")
                                    boolean includeDrops) {
        SchemaModelService.Model model = models.require(uuid);
        DataSource target = source(dataSourceId == null ? model.dataSourceId() : dataSourceId);
        String against = schema == null ? model.schema() : schema;
        SchemaFingerprint.Snapshot actual = fingerprints.read(target, against);

        SchemaDiff.Result plan = SchemaDiff.compute(model, actual, against, includeDrops);
        Map<String, Object> body = new LinkedHashMap<>(plan.asMap());
        body.put("modelUuid", uuid);
        body.put("dataSource", target.getName());
        body.put("takenAt", actual.takenAt());
        body.put("reverse", reverseOf(plan, actual, against));
        return withImpact(body, target.getId(), plan);
    }

    /** What an unsaved edit would cost; uses the objects from the screen and stores nothing. */
    @PostMapping("/{uuid}/preview-plan")
    public Map<String, Object> previewPlan(@PathVariable("uuid") String uuid,
                                           @RequestParam(name = "dataSourceId", required = false)
                                           Long dataSourceId,
                                           @RequestParam(name = "schema", required = false)
                                           String schema,
                                           @RequestParam(name = "includeDrops",
                                                   defaultValue = "false") boolean includeDrops,
                                           @RequestBody SchemaModelController.Revision revision) {
        SchemaModelService.Model stored = models.require(uuid);
        SchemaModelService.Model draft = new SchemaModelService.Model(stored.uuid(), stored.name(),
                stored.dataSourceId(), stored.schema(),
                revision.objects() == null || revision.objects().isEmpty()
                        ? stored.objects() : rehash(revision.objects()));

        DataSource target = source(dataSourceId == null ? draft.dataSourceId() : dataSourceId);
        String against = schema == null ? draft.schema() : schema;
        SchemaFingerprint.Snapshot actual = fingerprints.read(target, against);
        SchemaDiff.Result plan = SchemaDiff.compute(draft, actual, against, includeDrops);

        Map<String, Object> body = new LinkedHashMap<>(plan.asMap());
        body.put("modelUuid", uuid);
        body.put("dataSource", target.getName());
        body.put("preview", true);
        body.put("reverse", reverseOf(plan, actual, against));
        return withImpact(body, target.getId(), plan);
    }

    /** Hashes what a screen sends rather than trusting its hashes. */
    private static List<SchemaObject> rehash(List<SchemaObject> objects) {
        List<SchemaObject> out = new java.util.ArrayList<>();
        for (SchemaObject object : objects) {
            out.add(SchemaObject.of(object.kind(), object.name(), object.definition(),
                    object.facts()));
        }
        return out;
    }

    /** Stores a plan so it can be reviewed and then applied unchanged. */
    @PostMapping("/{uuid}/plan")
    public Map<String, Object> savePlan(@PathVariable("uuid") String uuid,
                                        @RequestParam(name = "dataSourceId", required = false)
                                        Long dataSourceId,
                                        @RequestParam(name = "schema", required = false)
                                        String schema,
                                        @RequestParam(name = "includeDrops", defaultValue = "false")
                                        boolean includeDrops) {
        SchemaModelService.Model model = models.require(uuid);
        long targetId = dataSourceId == null ? model.dataSourceId() : dataSourceId;
        DataSource target = source(targetId);
        String against = schema == null ? model.schema() : schema;
        SchemaDiff.Result plan =
                SchemaDiff.compute(model, fingerprints.read(target, against), against,
                        includeDrops);

        /* The objects the plan touches as they stand now, kept for describing the way back. */
        java.util.Map<String, SchemaObject> live = fingerprints.read(target, against).byKey();
        java.util.List<SchemaObject> touched = new java.util.ArrayList<>();
        for (ChangeStep step : plan.steps()) {
            /*
             * The step's object key is already in SchemaObject.key() form, so it is looked up as
             * is.
             */
            SchemaObject previous = live.get(step.objectKey());
            if (previous != null) {
                touched.add(previous);
            }
        }

        String planUuid = plans.save(plan, targetId, uuid, actor(), touched);
        Map<String, Object> body = new LinkedHashMap<>(plan.asMap());
        body.put("plan", planUuid);
        body.put("dataSource", target.getName());
        body.put("message", plan.reading() + " Stored as plan " + planUuid
                + " - review it, then apply that plan.");
        body.put("reverse", ReversePlan.of(plan.steps(),
                touched.stream().collect(java.util.stream.Collectors.toMap(SchemaObject::key,
                        o -> o, (a, b) -> a, java.util.LinkedHashMap::new)),
                against).asMap());
        return withImpact(body, targetId, plan);
    }

    /** Adds what this plan would do to the datasets reading that data source. */
    private Map<String, Object> withImpact(Map<String, Object> body, long dataSourceId,
                                           SchemaDiff.Result plan) {
        List<ChangeImpact.Impact> impacts = impact.of(dataSourceId, plan.steps());
        body.put("impact", impacts.stream().map(ChangeImpact.Impact::asMap).toList());
        body.put("impactReading", ChangeImpact.reading(impacts));
        return body;
    }

    /** The way back, worked out on every plan and not only on a stored one. */
    private static Map<String, Object> reverseOf(SchemaDiff.Result plan,
                                                 SchemaFingerprint.Snapshot actual,
                                                 String schema) {
        Map<String, SchemaObject> live = actual.byKey();
        Map<String, SchemaObject> touched = new LinkedHashMap<>();
        for (ChangeStep step : plan.steps()) {
            SchemaObject previous = live.get(step.objectKey());
            if (previous != null) {
                touched.put(previous.key(), previous);
            }
        }
        return ReversePlan.of(plan.steps(), touched, schema).asMap();
    }

    /** The plans worked out for a model, newest first. */
    @GetMapping("/{uuid}/plans")
    public List<Map<String, Object>> plans(@PathVariable("uuid") String uuid) {
        return plans.plans(uuid);
    }

    /** A stored plan as it was reviewed. */
    @GetMapping("/plans/{planUuid}")
    public Map<String, Object> plan(@PathVariable("planUuid") String planUuid) {
        PlanStore.StoredPlan plan = plans.require(planUuid);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("plan", plan.uuid());
        body.put("model", plan.modelUuid());
        body.put("dataSourceId", plan.dataSourceId());
        body.put("schema", plan.schema());
        body.put("fingerprint", plan.fingerprint());
        body.put("searchPath", plan.searchPath());
        body.put("createdBy", plan.createdBy());
        body.put("approvedBy", plan.approvedBy());
        body.put("rejectedBy", plan.rejectedBy());
        body.put("decisionNote", plan.decisionNote());
        body.put("steps", plan.steps().stream().map(ChangeStep::asMap).toList());
        body.put("runs", plans.runs(planUuid));
        /* Recomputed on read, since datasets may change between review and apply. */
        List<ChangeImpact.Impact> impacts = impact.of(plan.dataSourceId(), plan.steps());
        body.put("impact", impacts.stream().map(ChangeImpact.Impact::asMap).toList());
        body.put("impactReading", ChangeImpact.reading(impacts));
        return body;
    }

    /** A second person's decision about a plan, required only where a four-eyes policy applies. */
    @PostMapping("/plans/{planUuid}/approve")
    public Map<String, Object> approve(@PathVariable("planUuid") String planUuid,
                                       @RequestBody(required = false) Decision decision) {
        plans.decide(planUuid, true, actor(), decision == null ? null : decision.note());
        return Map.of("plan", planUuid, "approvedBy", actor(),
                "message", "Approved. It can now be applied - which is still a separate step,"
                        + " with its own confirmation for anything destructive.");
    }

    @PostMapping("/plans/{planUuid}/reject")
    public Map<String, Object> reject(@PathVariable("planUuid") String planUuid,
                                      @RequestBody(required = false) Decision decision) {
        plans.decide(planUuid, false, actor(), decision == null ? null : decision.note());
        return Map.of("plan", planUuid, "rejectedBy", actor(),
                "message", "Rejected, with your name against it. This plan will not be applied;"
                        + " work out a new one.");
    }

    /** Why the plan was approved or rejected. */
    public record Decision(String note) {
    }

    /** Applies a stored plan. The only call in this controller that writes DDL. */
    @PostMapping("/plans/{planUuid}/apply")
    public Map<String, Object> apply(@PathVariable("planUuid") String planUuid,
                                     @RequestBody(required = false) Application application) {
        Application request = application == null
                ? new Application(List.of(), false, null) : application;
        return executor.apply(planUuid,
                request.confirm() == null ? Set.of() : Set.copyOf(request.confirm()),
                request.resuming(), actor(), request.note());
    }

    /**
     * What somebody typed to confirm the destructive steps; {@code resume} is boxed so an omitted
     * value defaults to false.
     */
    public record Application(List<String> confirm, Boolean resume, String note) {

        public boolean resuming() {
            return Boolean.TRUE.equals(resume);
        }
    }

    /** What the partition policies say is missing - and, when asked, makes it. Creating only. */
    @PostMapping("/partitions/maintain")
    public Map<String, Object> maintainPartitions(
            @RequestParam(name = "dryRun", defaultValue = "true") boolean dryRun) {
        return partitions.maintain(dryRun);
    }

    /** The way back from this plan, and whether there is one. */
    @GetMapping("/plans/{planUuid}/reverse")
    public Map<String, Object> reverse(@PathVariable("planUuid") String planUuid) {
        PlanStore.StoredPlan plan = plans.require(planUuid);
        ReversePlan.Result result = ReversePlan.of(plan.steps(), plans.before(planUuid),
                plan.schema());
        Map<String, Object> body = new LinkedHashMap<>(result.asMap());
        body.put("plan", planUuid);
        body.put("schema", plan.schema());
        return body;
    }

    /** How far the running step has got, read over a separate connection. */
    @GetMapping("/plans/{planUuid}/progress")
    public Map<String, Object> progress(@PathVariable("planUuid") String planUuid) {
        return executor.progress(planUuid);
    }

    private DataSource source(long id) {
        return dataSources.findById(id).orElseThrow(
                () -> new IllegalArgumentException("There is no data source " + id + "."));
    }

    private static String actor() {
        return SchemaModelController.actor();
    }
}
