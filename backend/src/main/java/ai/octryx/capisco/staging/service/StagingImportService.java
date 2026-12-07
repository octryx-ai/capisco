package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.moduleapi.ModuleConfiguration;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.*;

import static ai.octryx.capisco.staging.service.ImportKinds.*;
import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;

/**
 * Plays a configuration from the repository into this environment, matched by stable identifier, never by id.
 * It first shows what changes (compare), then acts (applyBundle); mirror mode also removes and publishes.
 */
@Service
public class StagingImportService {

    private static final Logger logger = LoggerFactory.getLogger(StagingImportService.class);

    /**
     * What an import would do to one object. {@code kind}, {@code verdict} and {@code hint} are KEYS, not texts - the
     * translation happens in the UI.
     */
    public record Difference(String kind, String identifier, String name, String verdict,
                              List<String> fields, String hint, String hintValue) {
        public Difference(String kind, String identifier, String name, String verdict,
                           List<String> fields, String hint) {
            this(kind, identifier, name, verdict, fields, hint, null);
        }
    }

    @PersistenceContext
    private EntityManager entityManager;

    private final PlatformTransactionManager transactions;

    /** The modules that carry configuration of their own; empty when none do. */
    private final List<ModuleConfiguration> moduleConfigurations;

    private final ImportRun run = new ImportRun();
    private final ImportDb db;
    private final ImportSurplus surplus;
    private final ImportFieldComparison fields;
    private final ImportTenants tenants;
    private final ImportBindings bindings;
    private final ImportLayouts layouts;
    private final ImportModules modules;
    private final ImportComparison comparison;
    private final ImportWriter writer;
    private final ImportConnections connections;
    private final ImportTexts texts;
    private final ImportFixUps fixUps;
    private final StagingConfigurationGaps openValues;

    @Autowired
    public StagingImportService(PlatformTransactionManager transactions,
                                List<ModuleConfiguration> moduleConfigurations) {
        this.transactions = transactions;
        this.moduleConfigurations = List.copyOf(moduleConfigurations);
        db = new ImportDb(run, () -> entityManager);
        surplus = new ImportSurplus(db, run);
        fields = new ImportFieldComparison(db, run);
        tenants = new ImportTenants(db, fields, run);
        bindings = new ImportBindings(db);
        layouts = new ImportLayouts(db, run);
        modules = new ImportModules(this.moduleConfigurations);
        comparison = new ImportComparison(bindings, db, fields, layouts, modules, surplus, tenants);
        writer = new ImportWriter(db, run);
        connections = new ImportConnections(db, fields);
        texts = new ImportTexts(db, fields, run);
        fixUps = new ImportFixUps(db, run, transactions);
        openValues = new StagingConfigurationGaps(connections, db, modules, this.moduleConfigurations);
    }

    /** Workspaces by key; absent in tests that build the service by hand. */
    private StagingWorkspaces workspaces;

    @Autowired(required = false)
    public void setWorkspaces(StagingWorkspaces workspaces) {
        this.workspaces = workspaces;
    }

    /** Published ontologies by workspace key; absent in tests that build the service by hand. */
    private StagingOntology ontology;

    @Autowired(required = false)
    public void setOntology(StagingOntology ontology) {
        this.ontology = ontology;
    }

    /** Service target policies, team snippets and event triggers; absent in tests that build the service by hand. */
    private StagingTeamwork teamwork;

    @Autowired(required = false)
    public void setTeamwork(StagingTeamwork teamwork) {
        this.teamwork = teamwork;
    }

    /** Uploaded icons by key; absent in tests that build the service by hand. */
    private StagingIcons icons;

    @Autowired(required = false)
    public void setIcons(StagingIcons icons) {
        this.icons = icons;
    }

    public StagingImportService(PlatformTransactionManager transactions) {
        this(transactions, List.of());
    }

    /** Workspace scoping of imports; absent in tests that build the service by hand. */
    private WorkspaceImportPlanner planner;
    private GlobalImportConflicts globals;
    private WorkspaceOwnerImport ownerImport;

    @Autowired(required = false)
    public void setWorkspaceImport(WorkspaceImportPlanner planner, GlobalImportConflicts globals,
                                   WorkspaceOwnerImport ownerImport) {
        this.planner = planner;
        this.globals = globals;
        this.ownerImport = ownerImport;
    }

    /** The plan; an owner's import (not an administrator's) must not name foreign objects. */
    private WorkspaceImportPlan plan(Map<String, String> files, WorkspaceImportPlan.Request request, boolean dryRun) {
        if (planner == null) return WorkspaceImportPlan.unscoped(files);
        WorkspaceImportPlan plan = planner.plan(files, request, dryRun);
        if (!request.admin()) ownerImport.requireAllowedReferences(plan);
        return plan;
    }

    @Transactional(readOnly = true)
    public List<Difference> compare(Map<String, String> files, boolean mirror) {
        return compare(files, mirror, WorkspaceImportPlan.Request.none());
    }

    /** What the import would change, scoped to the target workspace, with its Global conflicts on top. */
    @Transactional(readOnly = true)
    public List<Difference> compare(Map<String, String> bundle, boolean mirror, WorkspaceImportPlan.Request request) {
        WorkspaceImportPlan plan = plan(bundle, request, true);
        run.scope.set(plan.scope());
        try {
            List<Difference> out = new ArrayList<>(plan.differences());
            out.addAll(compareFiles(plan.files(), mirror));
            return out;
        } finally {
            run.scope.remove();
        }
    }

    private List<Difference> compareFiles(Map<String, String> files, boolean mirror) {
        run.renamedSources.set(surplus.renamedSources(files));
        run.renamedDatasets.set(surplus.renamedDatasets(files));
        run.adoptedMenus.set(surplus.menuAdoptions(files));
        try {
            List<Difference> differences = new ArrayList<>(comparison.compareAll(files, mirror));
            if (workspaces != null) differences.addAll(folderDifferences(files, StagingWorkspaces.FOLDER, workspaces::compare));
            if (ontology != null) differences.addAll(folderDifferences(files, StagingOntology.FOLDER, ontology::compare));
            if (icons != null) differences.addAll(folderDifferences(files, StagingIcons.FOLDER, icons::compare));
            if (teamwork != null) {
                for (String folder : StagingTeamwork.FOLDERS) {
                    differences.addAll(folderDifferences(files, folder, c -> teamwork.compare(folder, c)));
                }
            }
            return differences;
        } finally {
            run.renamedSources.remove();
            run.renamedDatasets.remove();
            run.adoptedMenus.remove();
        }
    }

    /** Variables without a value and connections without an address or a login: what the form fills in. */
    @Transactional(readOnly = true)
    public Map<String, Object> openValues() {
        return openValues.openValues();
    }

    /** Plays the repository in, every file in its own transaction. */
    public Map<String, Object> applyBundle(Map<String, String> files, String user, boolean mirror, boolean publish) {
        return applyBundle(files, user, mirror, publish, WorkspaceImportPlan.Request.none());
    }

    /** As above, changing only the target workspace (named, or the bundle's only one) and its Global assignments. */
    public synchronized Map<String, Object> applyBundle(Map<String, String> bundle, String user, boolean mirror,
                                                      boolean publish, WorkspaceImportPlan.Request request) {
        WorkspaceImportPlan plan = plan(bundle, request, false);
        run.scope.set(plan.scope());
        try {
            Map<String, Object> result = applyFiles(plan.files(), user, mirror, publish);
            if (plan.workspaceKey() != null) {
                result.put("workspace", plan.workspaceKey());
                result.put("conflicts", plan.conflicts());
                result.put("assigned", globals == null ? 0 : globals.assign(plan, bundle, user));
                @SuppressWarnings("unchecked") List<String> hints = (List<String>) result.get("notes");
                hints.addAll(plan.notes());
            }
            return result;
        } finally {
            run.scope.remove();
            run.path.remove();
        }
    }

    /** True when the bundle goes into one workspace; a mirror run then deletes nothing outside it. */
    public boolean scopedToWorkspace(Map<String, String> files, WorkspaceImportPlan.Request request) {
        return planner != null && WorkspaceImportPlanner.targetKey(files, request.workspaceKey()) != null;
    }

    private Map<String, Object> applyFiles(Map<String, String> files, String user, boolean mirror, boolean publish) {
        int created = 0, changed = 0, unchanged = 0, skipped = 0;
        List<String> hints = new ArrayList<>();
        run.pendingReferences.clear();
        run.openRoutes.clear();
        run.mirrorRun = mirror;

        TransactionTemplate ownTransaction = new TransactionTemplate(transactions);
        ownTransaction.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);

        // Menu entries that are this installation's own copy of the repository's take its uuid first, so every file
        // below - parents included - finds them (see menuAdoptions).
        int adopted = 0;
        Map<String, Long> adoptions = ownTransaction.execute(status -> surplus.menuAdoptions(files));
        for (var a : (adoptions == null ? Map.<String, Long>of() : adoptions).entrySet()) {
            try {
                ownTransaction.executeWithoutResult(status -> entityManager.createNativeQuery(
                                "UPDATE menu_items SET uuid = :u WHERE id = :id")
                        .setParameter("u", a.getKey()).setParameter("id", a.getValue()).executeUpdate());
                adopted++;
            } catch (Exception ex) {
                hints.add("menu/" + a.getKey() + ".json: not adopted - " + rootCause(ex));
            }
        }
        if (adopted > 0) {
            hints.add("menu: " + adopted + " entr" + (adopted == 1 ? "y" : "ies") + " of this installation recognised"
                    + " as the repository's (same place) and updated in place instead of added a second time");
        }

        for (var e : sortedFiles(files)) {
            String path = e.getKey();
            if (!path.endsWith(".json") || path.equals("manifest.json")) continue;
            try {
                JsonNode content = MAPPER.readTree(e.getValue());
                run.path.set(path);
                String result = ownTransaction.execute(status -> {
                    String r = applyOne(path, content, user, hints, publish);
                    // Flushed inside this transaction, so a constraint that only bites on write bites here - where it
                    // costs one file - rather than at the commit of everything.
                    entityManager.flush();
                    return r;
                });
                switch (result == null ? "skipped" : result) {
                    case "created" -> created++;
                    case "changed" -> changed++;
                    case "unchanged" -> unchanged++;
                    default -> skipped++;
                }
            } catch (Exception ex) {
                hints.add(path + ": " + rootCause(ex));
                skipped++;
            }
        }
        // Second pass for references that still pointed into the void on the first - a menu item can come up before
        // its parent.
        int resolvedLater = fixUps.fixUpReferences(hints) + fixUps.fixUpRoutes(hints);
        try {
            ownTransaction.executeWithoutResult(status -> texts.sourceHashes());
        } catch (Exception noHashes) {
            hints.add("translations: fingerprints not computed - " + rootCause(noHashes));
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("created", created);
        result.put("updated", changed);
        result.put("unchanged", unchanged);
        result.put("skipped", skipped);
        result.put("relinked", resolvedLater);
        result.put("notes", hints);
        return result;
    }

    /**
     * Delete what stands here and is missing in the repository. A step of its own AFTER the import, and EVERY object
     * in its OWN transaction.
     */
    public Map<String, Object> cleanUp(Map<String, String> files) {
        int deleted = 0;
        List<String> hints = new ArrayList<>();
        TransactionTemplate ownTransaction = new TransactionTemplate(transactions);
        ownTransaction.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);

        Set<String> covered = surplus.coveredKinds(files);
        for (Stored b : STORED_VARIANTS) {
            if (!covered.contains(b.area())) continue;
            Set<String> inRepo = surplus.identifiersInRepo(files, b);
            Set<Long> registeredHere = surplus.registeredByModules(b);
            for (Object[] z : db.localRows(b)) {
                String identifier = z[0] == null ? null : String.valueOf(z[0]);
                if (identifier == null || inRepo.contains(identifier)) continue;
                Long id = ((Number) z[2]).longValue();
                if (registeredHere.contains(id)) continue;
                String name = z[1] == null ? identifier : String.valueOf(z[1]);
                if ("datasources".equals(b.area())) {
                    String usedBy = db.dataSourceInUse(id);
                    if (usedBy != null) {
                        hints.add("datasources '" + name + "': still used here by " + usedBy + ", kept");
                        continue;
                    }
                }
                try {
                    ownTransaction.executeWithoutResult(status -> {
                        for (String before : b.beforeDelete()) {
                            entityManager.createNativeQuery(before).setParameter("id", id).executeUpdate();
                        }
                        entityManager.createNativeQuery(
                                "DELETE FROM " + b.table() + " WHERE id = :id")
                                .setParameter("id", id).executeUpdate();
                        entityManager.flush();
                    });
                    deleted++;
                    logger.info("{} '{}' removed (no longer present in the repository)", b.area(), name);
                } catch (Exception ex) {
                    hints.add(b.area() + " '" + name + "': still in use here, kept");
                }
            }
        }

        // Translations: a pass of their own, because a block is identified by a pair of values and spans many rows.
        // As above EVERY block in its OWN transaction - a block that jams must not tear the others down with it.
        for (TextBlock block : surplus.surplusTranslations(files)) {
            try {
                ownTransaction.executeWithoutResult(status -> {
                    entityManager.createNativeQuery("DELETE FROM translation_entries "
                                    + "WHERE namespace = :n AND language_code = :s")
                            .setParameter("n", block.area())
                            .setParameter("s", block.language()).executeUpdate();
                    entityManager.flush();
                });
                deleted++;
                logger.info("translations '{}' removed (no longer present in the repository)",
                        block.label());
            } catch (Exception ex) {
                hints.add("translations '" + block.label() + "': still in use here, kept");
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("deleted", deleted);
        result.put("notes", hints);
        return result;
    }

    /** A new application of a workspace import belongs to the target workspace right away. */
    private void placeInTarget(Long applicationId) {
        ImportOwnerScope scope = run.scope.get();
        if (scope == null || scope.workspaceId() == null || scope.workspaceId() < 0) return;
        entityManager.createNativeQuery("INSERT INTO workspace_applications (workspace_id, application_id, position) "
                        + "SELECT :w, :a, coalesce(max(position), -1) + 1 FROM workspace_applications WHERE workspace_id = :w")
                .setParameter("w", scope.workspaceId()).setParameter("a", applicationId).executeUpdate();
    }

    /** The differences of the files in one folder, each judged by {@code compare}. */
    private List<Difference> folderDifferences(Map<String, String> files, String folder,
                                               java.util.function.Function<JsonNode, Difference> compare) {
        List<Difference> out = new ArrayList<>();
        for (var e : files.entrySet()) {
            if (!e.getKey().startsWith(folder + "/")) continue;
            try {
                out.add(compare.apply(MAPPER.readTree(e.getValue())));
            } catch (Exception ex) {
                out.add(new Difference(folder, e.getKey(), e.getKey(), "unreadable", List.of(), "unreadable", ex.getMessage()));
            }
        }
        return out;
    }

    private String applyOne(String path, JsonNode content, String user, List<String> hints,
                              boolean publish) {
        if (path.startsWith(StagingWorkspaces.FOLDER + "/")) {
            return workspaces == null ? "skipped" : workspaces.apply(content, hints);
        }
        if (path.startsWith(StagingOntology.FOLDER + "/")) {
            ImportOwnerScope scope = run.scope.get();
            return ontology == null ? "skipped" : ontology.apply(content, hints, scope == null ? null : scope.workspaceId());
        }
        if (path.startsWith(StagingIcons.FOLDER + "/")) {
            return icons == null ? "skipped" : icons.apply(content, hints);
        }
        for (String folder : StagingTeamwork.FOLDERS) {
            if (path.startsWith(folder + "/")) {
                ImportOwnerScope scope = run.scope.get();
                return teamwork == null ? "skipped"
                        : teamwork.apply(folder, content, hints, scope == null ? null : scope.workspaceId(), user);
            }
        }
        if (path.startsWith("environment/")) {
            return connections.variable(content);
        }
        if (path.startsWith("datasources/") || path.startsWith("service-connections/")) {
            return connections.connection(path.startsWith("datasources/"), content, hints);
        }
        if (path.startsWith("module-bindings/")) {
            return bindings.moduleBinding(content, user);
        }
        if (path.startsWith("pii-fields/")) {
            return bindings.piiField(content, user);
        }
        if (path.startsWith("approval-policies/")) {
            return bindings.approvalPolicy(content, user);
        }
        if (path.startsWith("tenant-properties/")) {
            return tenants.tenantProperty(content);
        }
        if (path.startsWith("tenants/")) {
            return tenants.tenant(content);
        }
        if (path.startsWith("languages/")) {
            return texts.language(content);
        }
        if (path.startsWith("translation-namespaces/")) {
            return texts.translationArea(content);
        }
        if (path.startsWith("translations/")) {
            return texts.translations(content);
        }
        if (path.startsWith("roles/")) {
            return tenants.role(content);
        }
        if (path.startsWith("groups/")) {
            return tenants.group(content);
        }
        if (path.startsWith("scripts/")) {
            return writer.importScript(content, user);
        }
        if (path.startsWith("pages/layout/")) {
            return layouts.pageLayout(content, user, publish);
        }
        if (path.startsWith("workflows/graph/")) {
            return layouts.flowStructure(content, user, publish);
        }

        if (path.startsWith("schema-models/")) {
            return layouts.schemaModel(content, user, hints);
        }

        if (path.startsWith("modules/")) {
            return modules.moduleApply(path, content, user, publish, hints);
        }

        ImportKind importKind = IMPORT_KINDS.get(area(path));
        if (importKind == null) return "skipped";

        String identifier = text(content, importKind.idField());
        if (identifier == null) return "skipped";
        Long id = db.kindId(importKind, content, identifier);

        if (id == null) {
            if (!writer.create(importKind, content)) return "skipped";
            Long newId = db.idOfKind(importKind, identifier);
            if (newId != null) writer.writeAttachments(area(path), newId, content);
            if (newId != null && "applications".equals(importKind.table())) placeInTarget(newId);
            return "created";
        }
        List<String> differing = fields.compareFields(importKind, id, content);
        // References and attachments belong to it: otherwise the preview shows a difference that the import does not
        // touch afterwards.
        differing.addAll(fields.compareReferences(importKind, id, content));
        List<String> attachments = fields.compareAttachments(area(path), id, content);
        if (differing.isEmpty() && attachments.isEmpty()) return "unchanged";
        if (!differing.isEmpty()) writer.update(importKind, id, content);
        if (!attachments.isEmpty()) writer.writeAttachments(area(path), id, content);
        return "changed";
    }
}
