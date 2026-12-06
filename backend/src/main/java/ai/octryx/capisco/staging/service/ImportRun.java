package ai.octryx.capisco.staging.service;

import java.util.*;

import static ai.octryx.capisco.staging.service.ImportKinds.*;


/** State of one comparison or import run: renames found up front and references still to resolve. */
final class ImportRun {

    /**
     * Data sources the repository renamed, for the duration of one comparison: new name -> the source here with the
     * same uuid. A comparison looks at one file at a time; without this a renamed source read as "obsolete" (sounds
     * like a deletion) and everything pointing at its new name as "not found", while the pull itself does the right
     * thing.
     */
    final ThreadLocal<Map<String, Long>> renamedSources = ThreadLocal.withInitial(Map::of);

    /** The same for datasets (new name -> dataset here with the file's uuid), during a comparison. */
    final ThreadLocal<Map<String, Long>> renamedDatasets = ThreadLocal.withInitial(Map::of);

    /**
     * Menu entries of this installation recognised as the repository's (file uuid -> row here), during a comparison.
     */
    final ThreadLocal<Map<String, Long>> adoptedMenus = ThreadLocal.withInitial(Map::of);

    final List<Pending> pendingReferences = new ArrayList<>();

    final List<PendingRoute> openRoutes = new ArrayList<>();

    /** The workspace the running comparison or import changes; null for an import without a workspace. */
    final ThreadLocal<ImportOwnerScope> scope = new ThreadLocal<>();

    /** The file being compared or imported, whose owner the scope knows. */
    final ThreadLocal<String> path = new ThreadLocal<>();

    /** Whether the running import mirrors; set there, it is synchronized. */
    boolean mirrorRun = true;
}
