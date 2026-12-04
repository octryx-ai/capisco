package ai.octryx.capisco.datamanagement.modelling;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Reads schemas, keeps them as models and compares them; administrators only, because a schema
 * read lists every table and column of a data source.
 */
@RestController
@RequestMapping("/api/schema-models")
@PreAuthorize("hasRole('ADMIN')")
public class SchemaModelController {

    private final SchemaFingerprint fingerprints;
    private final SchemaModelService models;
    private final DataSourceRepository dataSources;

    public SchemaModelController(SchemaFingerprint fingerprints, SchemaModelService models,
                                 DataSourceRepository dataSources) {
        this.fingerprints = fingerprints;
        this.models = models;
        this.dataSources = dataSources;
    }

    /** What is actually in a schema right now, as the full object list. */
    @GetMapping("/read/{dataSourceId}")
    public Map<String, Object> read(@PathVariable("dataSourceId") long dataSourceId,
                                    @RequestParam(name = "schema", required = false)
                                    String schema) {
        SchemaFingerprint.Snapshot snapshot = fingerprints.read(source(dataSourceId), schema);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("dataSource", snapshot.dataSource());
        body.put("schema", snapshot.schema());
        body.put("takenAt", snapshot.takenAt());
        body.put("fingerprint", snapshot.fingerprint());
        body.put("counts", SchemaModelService.countByKind(snapshot.objects()));
        body.put("objects", snapshot.objects());
        return body;
    }

    /** The fingerprint alone - the cheap "did anything change at all" answer. */
    @GetMapping("/fingerprint/{dataSourceId}")
    public Map<String, Object> fingerprint(@PathVariable("dataSourceId") long dataSourceId,
                                           @RequestParam(name = "schema", required = false)
                                           String schema) {
        SchemaFingerprint.Snapshot snapshot = fingerprints.read(source(dataSourceId), schema);
        return Map.of("dataSource", snapshot.dataSource(), "schema", snapshot.schema(),
                "takenAt", snapshot.takenAt(), "objects", snapshot.objects().size(),
                "fingerprint", snapshot.fingerprint());
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(name = "dataSourceId", required = false)
                                          Long dataSourceId) {
        return models.list(dataSourceId);
    }

    /** Reads a live schema and keeps it as the wanted state. */
    @PostMapping("/adopt/{dataSourceId}")
    public Map<String, Object> adopt(@PathVariable("dataSourceId") long dataSourceId,
                                     @RequestParam(name = "schema", required = false) String schema,
                                     @RequestParam(name = "name", required = false) String name) {
        return models.adopt(dataSourceId, schema, name, actor());
    }

    /**
     * Whether an environment still matches the model; the data source may differ from the one it
     * was adopted from.
     */
    @GetMapping("/{uuid}/drift")
    public Map<String, Object> drift(@PathVariable("uuid") String uuid,
                                     @RequestParam(name = "dataSourceId", required = false)
                                     Long dataSourceId,
                                     @RequestParam(name = "schema", required = false)
                                     String schema) {
        SchemaModelService.Model model = models.require(uuid);
        long targetId = dataSourceId == null ? model.dataSourceId() : dataSourceId;
        DataSource target = source(targetId);
        SchemaFingerprint.Snapshot actual =
                fingerprints.read(target, schema == null ? model.schema() : schema);

        DriftReport.Result result = DriftReport.compare(
                model.name(), model.byKey(),
                target.getName() + " / " + actual.schema(), actual.byKey(),
                ignoring(models.acknowledged(uuid), model, actual));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model.name());
        body.put("modelUuid", uuid);
        body.put("against", target.getName());
        body.put("schema", actual.schema());
        body.put("takenAt", actual.takenAt());
        body.put("same", result.same());
        body.put("matching", result.matching());
        body.put("findings", result.findings());
        body.put("message", result.reading());
        return body;
    }

    /**
     * What the drift report should not ask about: acknowledgements and the partitions of tables
     * with a policy.
     */
    private static Set<String> ignoring(Set<String> acknowledged,
                                        SchemaModelService.Model model,
                                        SchemaFingerprint.Snapshot actual) {
        Set<String> ignore = new java.util.LinkedHashSet<>(acknowledged);
        for (SchemaObject object : model.objects()) {
            if (!SchemaObject.TABLE.equals(object.kind())) {
                continue;
            }
            PartitionPolicy policy;
            try {
                policy = PartitionPolicy.of(object);
            } catch (IllegalArgumentException e) {
                // A policy that cannot be read claims nothing, so its partitions stay in the
                // report.
                continue;
            }
            if (policy == null) {
                continue;
            }
            for (SchemaObject live : actual.objects()) {
                if (SchemaObject.PARTITION.equals(live.kind())
                        && object.name().equals(String.valueOf(live.facts().get("parent")))) {
                    ignore.add(live.key());
                }
            }
        }
        return ignore;
    }

    /** Two live schemas against each other, with no model in between. */
    @GetMapping("/compare")
    public Map<String, Object> compare(@RequestParam("left") long leftId,
                                       @RequestParam("right") long rightId,
                                       @RequestParam(name = "leftSchema", required = false)
                                       String leftSchema,
                                       @RequestParam(name = "rightSchema", required = false)
                                       String rightSchema) {
        SchemaFingerprint.Snapshot left = fingerprints.read(source(leftId), leftSchema);
        SchemaFingerprint.Snapshot right = fingerprints.read(source(rightId), rightSchema);
        DriftReport.Result result = DriftReport.compare(
                left.dataSource() + " / " + left.schema(), left.byKey(),
                right.dataSource() + " / " + right.schema(), right.byKey(),
                java.util.Set.of());

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("left", left.dataSource() + " / " + left.schema());
        body.put("right", right.dataSource() + " / " + right.schema());
        body.put("leftFingerprint", left.fingerprint());
        body.put("rightFingerprint", right.fingerprint());
        body.put("same", result.same());
        body.put("matching", result.matching());
        body.put("findings", result.findings());
        body.put("message", result.reading());
        return body;
    }

    /** The model as it stands - what the modelling screen loads. */
    @GetMapping("/{uuid}")
    public Map<String, Object> model(@PathVariable("uuid") String uuid) {
        SchemaModelService.Model model = models.require(uuid);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("uuid", model.uuid());
        body.put("name", model.name());
        body.put("dataSourceId", model.dataSourceId());
        body.put("schema", model.schema());
        body.put("objects", model.objects());
        body.put("counts", SchemaModelService.countByKind(model.objects()));
        body.put("acknowledged", models.acknowledged(uuid));
        body.put("versions", models.versions(uuid));
        return body;
    }

    /** Replaces what the model wants. Changes nothing in any database. */
    @PutMapping("/{uuid}")
    public Map<String, Object> replace(@PathVariable("uuid") String uuid,
                                       @RequestBody Revision revision) {
        return models.replace(uuid, revision.objects(), revision.note(), actor());
    }

    /** The wanted state as a screen sends it back. */
    public record Revision(List<SchemaObject> objects, String note) {
    }

    /**
     * Puts a recommended index into the model and no further; it is then planned like any other
     * change.
     */
    @PostMapping("/{uuid}/indexes")
    public Map<String, Object> addIndex(@PathVariable("uuid") String uuid,
                                        @RequestBody IndexProposal proposal) {
        SchemaModelService.Model model = models.require(uuid);
        String statement = proposal.statement() == null ? "" : proposal.statement().trim();
        java.util.regex.Matcher parsed = java.util.regex.Pattern.compile(
                "(?is)^CREATE\\s+(UNIQUE\\s+)?INDEX\\s+(\\S+)\\s+ON\\s+(?:\\S+\\.)?(\\S+)\\s*\\((.+)\\)\\s*;?$")
                .matcher(statement);
        if (!parsed.matches()) {
            throw new IllegalArgumentException("That does not read as a CREATE INDEX statement:"
                    + " \"" + statement + "\". It is taken apart here rather than stored as"
                    + " text, because the model has to know which table the index is on - a"
                    + " plan cannot work that out from a string.");
        }
        String name = parsed.group(2);
        String table = parsed.group(3);
        if (!model.byKey().containsKey(SchemaObject.TABLE + ":"
                + table.toLowerCase(java.util.Locale.ROOT))) {
            throw new IllegalArgumentException("This model has no table called " + table
                    + ". An index on a table the model does not describe would be planned"
                    + " against a table nobody is modelling.");
        }
        if (model.byKey().containsKey(SchemaObject.INDEX + ":"
                + name.toLowerCase(java.util.Locale.ROOT))) {
            throw new IllegalStateException("The model already has an index called " + name + ".");
        }

        // Qualified with the model's schema, the form planner and executor expect.
        String definition = "CREATE " + (parsed.group(1) == null ? "" : "UNIQUE ") + "INDEX "
                + name + " ON " + model.schema() + "." + table + " (" + parsed.group(4) + ")";

        java.util.List<SchemaObject> objects = new java.util.ArrayList<>(model.objects());
        objects.add(SchemaObject.of(SchemaObject.INDEX, name, definition,
                SchemaObject.facts("table", table, "inherited", false, "valid", true)));

        Map<String, Object> result = models.replace(uuid, objects,
                proposal.reason() == null || proposal.reason().isBlank()
                        ? "Index " + name + " added from a query plan"
                        : "Index " + name + ": " + proposal.reason(), actor());
        Map<String, Object> body = new LinkedHashMap<>(result);
        body.put("index", name);
        body.put("definition", definition);
        body.put("message", "Added to the model. Nothing has been created in any database -"
                + " plan it against an environment to see what building it would cost there.");
        return body;
    }

    /** An index a query plan suggested, on its way into the model. */
    public record IndexProposal(String statement, String reason) {
    }

    /** Records that an unclaimed object may be there, with the reason why. */
    @PostMapping("/{uuid}/acknowledge")
    public Map<String, Object> acknowledge(@PathVariable("uuid") String uuid,
                                           @RequestBody Acknowledgement body) {
        return models.acknowledge(uuid, body.objectKey(), body.reason(), actor());
    }

    public record Acknowledgement(String objectKey, String reason) {
    }

    private DataSource source(long id) {
        return dataSources.findById(id).orElseThrow(
                () -> new IllegalArgumentException("There is no data source " + id + "."));
    }

    static String actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null || auth.getName() == null ? "unknown" : auth.getName();
    }
}
