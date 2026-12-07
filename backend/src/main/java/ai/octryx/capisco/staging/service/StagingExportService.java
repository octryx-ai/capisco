package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.moduleapi.ModuleConfiguration;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.*;

import static ai.octryx.capisco.staging.service.ExportKinds.*;

/** Collects the configuration of an environment as readable files, one file per object, references by name or uuid. */
@Service
public class StagingExportService {

    private static final Logger logger = LoggerFactory.getLogger(StagingExportService.class);

    @PersistenceContext
    private EntityManager entityManager;

    /** The modules that have configuration of their own; empty when none is installed. */
    private final List<ModuleConfiguration> moduleConfigurations;

    private final ExportGeneric generic;
    private final ExportAccess access;
    private final ExportContent content;
    private final ExportConnections connections;
    private final ExportModules modules;

    @Autowired
    public StagingExportService(List<ModuleConfiguration> moduleConfigurations) {
        this();
        this.moduleConfigurations.addAll(moduleConfigurations);
    }

    public StagingExportService() {
        this.moduleConfigurations = new ArrayList<>();
        ExportDb db = new ExportDb(() -> entityManager);
        generic = new ExportGeneric(db);
        access = new ExportAccess(db);
        content = new ExportContent(db);
        connections = new ExportConnections(db);
        modules = new ExportModules(this.moduleConfigurations);
    }

    /** Workspaces by key; absent in tests that build the service by hand. */
    private StagingWorkspaces workspaces;

    @Autowired(required = false)
    public void setWorkspaces(StagingWorkspaces workspaces) {
        this.workspaces = workspaces;
    }

    /** Published versions in ontology_versions, one per row of ontologies (a workspace or Global); absent in hand-built tests. */
    private StagingOntology ontology;

    @Autowired(required = false)
    public void setOntology(StagingOntology ontology) {
        this.ontology = ontology;
    }

    /** Service target policies, team snippets and event triggers of workspaces; absent in hand-built tests. */
    private StagingTeamwork teamwork;

    @Autowired(required = false)
    public void setTeamwork(StagingTeamwork teamwork) {
        this.teamwork = teamwork;
    }

    /** Uploaded icons of the icon library; absent in hand-built tests. */
    private StagingIcons icons;

    @Autowired(required = false)
    public void setIcons(StagingIcons icons) {
        this.icons = icons;
    }

    /** Runs each part of the export in a read-only transaction of its own; absent when built by hand. */
    private TransactionTemplate parts;

    @Autowired(required = false)
    public void setTransactionManager(PlatformTransactionManager transactions) {
        TransactionTemplate template = new TransactionTemplate(transactions);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        template.setReadOnly(true);
        this.parts = template;
    }

    @FunctionalInterface
    private interface Part {
        void run() throws Exception;
    }

    /**
     * One part of the export, in a read-only transaction that is always rolled back. A failing read (a module table
     * not created yet) marks only that transaction, so the rest of the export and the caller's transaction survive.
     */
    private void part(String folder, Set<String> failed, Part body) {
        try {
            if (parts == null) {
                body.run();
                return;
            }
            parts.executeWithoutResult(status -> {
                status.setRollbackOnly();
                try {
                    body.run();
                } catch (Exception e) {
                    throw new IllegalStateException(e.getMessage(), e);
                }
            });
        } catch (Exception e) {
            failed.add(folder);
            logger.warn("Export part '{}' could not be collected: {}", folder, e.getMessage());
        }
    }

    /** The result of an export. Not only the files, but also the kinds whose export FAILED. */
    public record Export(Map<String, String> files, Set<String> failed, List<IdLeakCheck.Leak> idLeaks) {
        public Export(Map<String, String> files, Set<String> failed) {
            this(files, failed, IdLeakCheck.find(files));
        }
    }

    /**
     * Raised whenever the same configuration exports differently, so the pull guard renews its baseline instead of
     * reporting false conflicts. 4 = page links, page-query datasets, action dialogs and workflow sources by reference;
     * 5 = the owning workspace of workflows, datasets and mapping lists.
     */
    public static final int FORMAT = 5;

    /** All files of the current environment: relative path -> content. */
    public Export collect() {
        Map<String, String> files = new TreeMap<>();
        // Sorted, so that the message to the user reads the same every time.
        Set<String> failed = new TreeSet<>();
        for (ExportKind kind : KINDS) {
            part(kind.folder(), failed, () -> generic.collectKind(kind, files));
        }
        part("mapping-lists", failed, () -> generic.collectListEntries(files, failed));
        part("list-definitions", failed, () -> generic.collectListShape(files, failed));
        part("menu", failed, () -> generic.collectMenuPermissions(files, failed));
        part("applications", failed, () -> generic.collectApplicationRoles(files, failed));
        part("scripts", failed, () -> generic.collectScripts(files, failed));
        part("roles", failed, () -> access.collectPermissionModel(files, failed));
        part("translations", failed, () -> content.collectTranslations(files, failed));
        part("pages/layout", failed, () -> content.collectPageVersions(files, failed));
        part("workflows/graph", failed, () -> content.collectFlowVersions(files, failed));
        part("datasources", failed, () -> connections.collectDataSources(files, failed));
        part("module-bindings", failed, () -> access.collectModuleBindings(files, failed));
        part("pii-fields", failed, () -> access.collectPiiFields(files, failed));
        part("approval-policies", failed, () -> access.collectApprovalPolicies(files, failed));
        part("environment", failed, () -> connections.collectVariables(files, failed));
        part("schema-models", failed, () -> connections.collectSchemaModels(files, failed));
        if (workspaces != null) part("workspaces", failed, () -> workspaces.collect(files, failed));
        if (ontology != null) part(StagingOntology.FOLDER, failed, () -> ontology.collect(files, failed));
        if (icons != null) part(StagingIcons.FOLDER, failed, () -> icons.collect(files, failed));
        if (teamwork != null) teamwork.collect(files, failed);
        for (ModuleConfiguration module : moduleConfigurations) {
            part(ExportModules.folderOf(module), failed, () -> modules.collectModule(module, files));
        }
        modules.writeTableOfContents(files, failed);
        return new Export(files, failed);
    }

    /**
     * The top-level folders an export can contain - what an uploaded ZIP is checked against, so it cannot smuggle in
     * anything the importer was never meant to read.
     */
    public Set<String> knownTopFolders() {
        Set<String> out = new TreeSet<>(List.of("mapping-lists", "menu", "modules"));
        for (ExportKind kind : KINDS) out.add(kind.folder().split("/")[0]);
        for (String folder : FURTHER_KINDS) out.add(folder.split("/")[0]);
        return out;
    }

    /** The folder of a file - the same reading as in the manifest. */
    static String folderOf(String path) {
        return path.contains("/") ? path.substring(0, path.lastIndexOf('/')) : "";
    }
}
