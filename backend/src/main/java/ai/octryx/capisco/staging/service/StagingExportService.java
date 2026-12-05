package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.moduleapi.ModuleConfiguration;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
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

    /** The result of an export. Not only the files, but also the kinds whose export FAILED. */
    public record Export(Map<String, String> files, Set<String> failed, List<IdLeakCheck.Leak> idLeaks) {
        public Export(Map<String, String> files, Set<String> failed) {
            this(files, failed, IdLeakCheck.find(files));
        }
    }

    /**
     * Raised whenever the same configuration exports differently, so the pull guard renews its baseline instead of
     * reporting false conflicts. 4 = page links, page-query datasets, action dialogs and workflow sources by reference.
     */
    public static final int FORMAT = 4;

    /** All files of the current environment: relative path -> content. */
    @Transactional(readOnly = true)
    public Export collect() {
        Map<String, String> files = new TreeMap<>();
        // Sorted, so that the message to the user reads the same every time.
        Set<String> failed = new TreeSet<>();
        for (ExportKind kind : KINDS) {
            try {
                generic.collectKind(kind, files);
            } catch (Exception e) {
                failed.add(kind.folder());
                logger.warn("ExportKind '{}' could not be exported: {}", kind.folder(), e.getMessage());
            }
        }
        generic.collectListEntries(files, failed);
        generic.collectListShape(files, failed);
        generic.collectMenuPermissions(files, failed);
        generic.collectApplicationRoles(files, failed);
        generic.collectScripts(files, failed);
        access.collectPermissionModel(files, failed);
        content.collectTranslations(files, failed);
        content.collectPageVersions(files, failed);
        content.collectFlowVersions(files, failed);
        connections.collectDataSources(files, failed);
        access.collectModuleBindings(files, failed);
        access.collectPiiFields(files, failed);
        access.collectApprovalPolicies(files, failed);
        connections.collectVariables(files, failed);
        connections.collectSchemaModels(files, failed);
        if (workspaces != null) workspaces.collect(files, failed);
        modules.collectModules(files, failed);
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
