package ai.octryx.capisco.workspace.ownership;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.function.BiFunction;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * What a set of applications uses: the objects their pages name and, transitively, what those workflows, datasets,
 * data sources and service connections name in turn. Results are object refs (ids as text, target names for
 * connectors) per kind.
 */
@Service
public class WorkspaceUsages {

    private static final Pattern CONNECTOR_OPERATION = Pattern.compile("connector\\.([a-z][a-z0-9-]{0,62})\\.");
    private static final Pattern VARIABLE = Pattern.compile("\\$\\{([A-Za-z_][A-Za-z0-9_.\\-]*)}");

    private final JdbcTemplate jdbc;
    private final WorkspaceOwnership ownership;

    public WorkspaceUsages(JdbcTemplate jdbc, WorkspaceOwnership ownership) {
        this.jdbc = jdbc;
        this.ownership = ownership;
    }

    /** Everything a workspace uses: its applications' pages and its own workflows and datasets with what they name. */
    public Map<OwnedKind, Set<String>> ofWorkspace(long workspaceId) {
        return ofWorkspace(workspaceId, null, null);
    }

    /** As above, without starting from one owned object, so the result says whether anything else needs it. */
    private Map<OwnedKind, Set<String>> ofWorkspace(long workspaceId, OwnedKind skipKind, String skipRef) {
        List<Long> apps = jdbc.queryForList("SELECT application_id FROM workspace_applications WHERE workspace_id = ?",
                Long.class, workspaceId);
        Map<OwnedKind, Set<String>> seeds = empty();
        for (OwnedKind kind : List.of(OwnedKind.WORKFLOW, OwnedKind.DATASET, OwnedKind.MAPPING_LIST))
            seeds.get(kind).addAll(jdbc.queryForList("SELECT CAST(id AS VARCHAR(20)) FROM " + kind.table()
                    + " WHERE workspace_id = ?", String.class, workspaceId));
        if (skipKind != null) seeds.get(skipKind).remove(skipRef);
        return walk(apps, seeds, (kind, name) -> ownership.resolveName(kind, name, workspaceId).stream().toList());
    }

    /** What the pages of these applications use; names resolve to every object of that name (migration view). */
    public Map<OwnedKind, Set<String>> ofApplicationsByAnyName(Collection<Long> applicationIds) {
        return walk(applicationIds, empty(), ownership::idsNamed);
    }

    /** What the pages of these applications use, with names resolved inside one workspace. */
    public Map<OwnedKind, Set<String>> ofApplications(Collection<Long> applicationIds, Long workspaceId) {
        return walk(applicationIds, empty(),
                (kind, name) -> ownership.resolveName(kind, name, workspaceId).stream().toList());
    }

    /** What one object names itself: a workflow's graph references, a dataset's data sources. */
    public Set<ReferenceScanner.Reference> referencesOf(OwnedKind kind, String ref) {
        Set<ReferenceScanner.Reference> out = new LinkedHashSet<>();
        if (kind == OwnedKind.WORKFLOW) workflowGraphs(ref).forEach(g -> out.addAll(ReferenceScanner.inGraph(g)));
        if (kind == OwnedKind.DATASET) datasetSources(ref).forEach(id ->
                out.add(new ReferenceScanner.Reference(OwnedKind.DATA_SOURCE, String.valueOf(id), false)));
        return out;
    }

    /** True when something in the workspace other than the object itself needs it. */
    public boolean uses(long workspaceId, OwnedKind kind, String ref) {
        return ofWorkspace(workspaceId, kind, ref).getOrDefault(kind, Set.of()).contains(ref);
    }

    private Map<OwnedKind, Set<String>> walk(Collection<Long> applicationIds, Map<OwnedKind, Set<String>> found,
                                             BiFunction<OwnedKind, String, List<Long>> byName) {
        Deque<Map.Entry<OwnedKind, String>> queue = new ArrayDeque<>();
        found.forEach((kind, refs) -> refs.forEach(r -> queue.add(Map.entry(kind, r))));
        for (Long app : applicationIds) {
            for (String layout : pageLayouts(app)) {
                for (ReferenceScanner.Reference ref : ReferenceScanner.inLayout(layout))
                    add(found, queue, ref, byName);
            }
        }
        while (!queue.isEmpty()) {
            var next = queue.poll();
            switch (next.getKey()) {
                case WORKFLOW -> {
                    for (String graph : workflowGraphs(next.getValue())) {
                        for (ReferenceScanner.Reference ref : ReferenceScanner.inGraph(graph)) add(found, queue, ref, byName);
                        collect(CONNECTOR_OPERATION, graph, target -> push(found, queue, OwnedKind.CONNECTOR, target));
                    }
                }
                case DATASET -> datasetSources(next.getValue())
                        .forEach(id -> push(found, queue, OwnedKind.DATA_SOURCE, String.valueOf(id)));
                case DATA_SOURCE, SERVICE_CONNECTION -> variablesOf(next.getKey(), next.getValue())
                        .forEach(name -> byName.apply(OwnedKind.VARIABLE, name)
                                .forEach(id -> push(found, queue, OwnedKind.VARIABLE, String.valueOf(id))));
                case CONNECTOR -> connectionOf(next.getValue()).ifPresent(name -> byName.apply(
                        OwnedKind.SERVICE_CONNECTION, name).forEach(id ->
                        push(found, queue, OwnedKind.SERVICE_CONNECTION, String.valueOf(id))));
                default -> { }
            }
        }
        return found;
    }

    private void add(Map<OwnedKind, Set<String>> found, Deque<Map.Entry<OwnedKind, String>> queue,
                     ReferenceScanner.Reference ref, BiFunction<OwnedKind, String, List<Long>> byName) {
        if (!ref.byName()) {
            push(found, queue, ref.kind(), ref.value());
            return;
        }
        for (Long id : byName.apply(ref.kind(), ref.value())) push(found, queue, ref.kind(), String.valueOf(id));
    }

    private static void push(Map<OwnedKind, Set<String>> found, Deque<Map.Entry<OwnedKind, String>> queue,
                             OwnedKind kind, String ref) {
        if (found.get(kind).add(ref)) queue.add(Map.entry(kind, ref));
    }

    private List<String> pageLayouts(Long applicationId) {
        return jdbc.queryForList("SELECT v.layout_json FROM appbuilder_page_version v JOIN appbuilder_page p "
                + "ON p.id = v.page_id WHERE p.application_id = ? AND (v.version = p.active_version "
                + "OR v.version = p.draft_version)", String.class, applicationId);
    }

    private List<String> workflowGraphs(String workflowRef) {
        return jdbc.queryForList("SELECT CAST(v.nodes_data AS VARCHAR) FROM workflow_versions v JOIN workflows w "
                + "ON w.id = v.workflow_id WHERE w.id = ? AND (v.version = w.current_version "
                + "OR v.version = w.draft_version)", String.class, Long.parseLong(workflowRef));
    }

    private List<Long> datasetSources(String datasetRef) {
        long id = Long.parseLong(datasetRef);
        List<Long> out = new ArrayList<>(jdbc.queryForList(
                "SELECT datasource_id FROM datasets WHERE id = ? AND datasource_id IS NOT NULL", Long.class, id));
        out.addAll(jdbc.queryForList("SELECT datasource_id FROM dataset_datasources WHERE dataset_id = ?",
                Long.class, id));
        return out;
    }

    private Set<String> variablesOf(OwnedKind kind, String ref) {
        Set<String> names = new TreeSet<>();
        for (Map<String, Object> row : jdbc.queryForList("SELECT * FROM " + kind.table() + " WHERE id = ?",
                Long.parseLong(ref))) {
            row.values().forEach(v -> { if (v instanceof String s) collect(VARIABLE, s, names::add); });
        }
        return names;
    }

    private Optional<String> connectionOf(String targetRef) {
        if (!ownership.tableExists(OwnedKind.CONNECTOR.table())) return Optional.empty();
        return jdbc.queryForList("SELECT service_connection FROM connector_definition WHERE target_ref = ?",
                String.class, targetRef).stream().findFirst();
    }

    private static void collect(Pattern pattern, String text, java.util.function.Consumer<String> sink) {
        if (text == null) return;
        Matcher m = pattern.matcher(text);
        while (m.find()) sink.accept(m.group(1));
    }

    static Map<OwnedKind, Set<String>> empty() {
        Map<OwnedKind, Set<String>> out = new EnumMap<>(OwnedKind.class);
        for (OwnedKind kind : OwnedKind.values()) out.put(kind, new TreeSet<>());
        return out;
    }
}
