package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.model.Taxonomy;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/**
 * The object runtime for signed-in users. The client names only a workspace, a type, an id, a relation, concepts or
 * an action; every statement is built on the server from the published ontology.
 */
@RestController
@RequestMapping("/api/ontology/runtime")
@PreAuthorize("isAuthenticated()")
public class OntologyRuntimeController {

    private final OntologyRuntime runtime;
    private final ObjectSearch search;
    private final ObjectFacets facets;
    private final ObjectViews views;
    private final ObjectLinks links;
    private final ObjectActions actions;
    private final ExplorerLayouts layouts;

    public OntologyRuntimeController(OntologyRuntime runtime, ObjectSearch search, ObjectFacets facets,
                                     ObjectViews views, ObjectLinks links, ObjectActions actions, ExplorerLayouts layouts) {
        this.runtime = runtime;
        this.search = search;
        this.facets = facets;
        this.views = views;
        this.links = links;
        this.actions = actions;
        this.layouts = layouts;
    }

    @GetMapping("/types")
    public List<TypeInfo> types(@RequestParam(required = false) String workspace) {
        return search.types(workspace);
    }

    /** {@code concept} is "taxonomy:code", repeated for several taxonomies. */
    @GetMapping("/search")
    public List<SearchHit> search(@RequestParam(required = false) String workspace, @RequestParam(required = false) String q,
                                  @RequestParam(required = false) String type,
                                  @RequestParam(required = false, name = "concept") List<String> concepts) {
        return search.search(workspace, q, type, concepts);
    }

    @GetMapping("/facets")
    public List<Facet> facets(@RequestParam(required = false) String workspace, @RequestParam(required = false) String q,
                              @RequestParam(required = false) String type,
                              @RequestParam(required = false, name = "concept") List<String> concepts) {
        return facets.facets(workspace, q == null ? "" : q.trim(), type, concepts);
    }

    /** The taxonomies of the workspace's ontology, with the types they classify. */
    @GetMapping("/taxonomies")
    public List<Map<String, Object>> taxonomies(@RequestParam(required = false) String workspace) {
        VisibleOntology ontology = runtime.visible(workspace);
        return ontology.taxonomies().stream().map(t -> describe(ontology, t)).toList();
    }

    @GetMapping("/taxonomies/{taxonomy}")
    public Facet taxonomy(@RequestParam(required = false) String workspace, @PathVariable String taxonomy) {
        return facets.taxonomy(workspace, taxonomy).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @GetMapping("/objects/{type}/{id}")
    public ObjectView object(@RequestParam(required = false) String workspace, @PathVariable String type, @PathVariable String id) {
        return found(() -> views.view(workspace, type, id));
    }

    @GetMapping("/objects/{type}/{id}/relations/{relation}")
    public RelatedObjects related(@RequestParam(required = false) String workspace, @PathVariable String type, @PathVariable String id,
                                  @PathVariable String relation,
                                  @RequestParam(defaultValue = "forward") String direction,
                                  @RequestParam(defaultValue = "50") int limit) {
        return found(() -> views.related(workspace, type, id, relation, direction, limit));
    }

    /** Runs the workflow behind an action button of the object's type. */
    @PostMapping("/objects/{type}/{id}/actions/{action}")
    public ResponseEntity<Map<String, Object>> act(@RequestParam(required = false) String workspace, @PathVariable String type,
                                                   @PathVariable String id, @PathVariable String action) {
        try {
            return ResponseEntity.ok(found(() -> actions.run(workspace, type, id, action)));
        } catch (IllegalStateException inactive) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", String.valueOf(inactive.getMessage())));
        }
    }

    @GetMapping("/links")
    public Map<String, LinkTarget> links(@RequestParam(required = false) String workspace, @RequestParam Long datasetId) {
        return links.forDataset(workspace, datasetId);
    }

    /** The signed-in user's explorer layout around this object, or 204 when there is none. */
    @GetMapping("/explorer-layouts/{type}/{id}")
    public ResponseEntity<ExplorerLayout> layout(@RequestParam(required = false) String workspace, @PathVariable String type,
                                                 @PathVariable String id) {
        return layouts.find(workspace, type, id).map(ResponseEntity::ok).orElse(ResponseEntity.noContent().build());
    }

    @PutMapping("/explorer-layouts/{type}/{id}")
    public ExplorerLayout saveLayout(@RequestParam(required = false) String workspace, @PathVariable String type,
                                     @PathVariable String id, @RequestBody ExplorerLayout layout) {
        try {
            return layouts.save(workspace, type, id, layout);
        } catch (IllegalArgumentException refused) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, refused.getMessage());
        }
    }

    @DeleteMapping("/explorer-layouts/{type}/{id}")
    public ResponseEntity<Void> forgetLayout(@RequestParam(required = false) String workspace, @PathVariable String type,
                                             @PathVariable String id) {
        layouts.delete(workspace, type, id);
        return ResponseEntity.noContent().build();
    }

    private static Map<String, Object> describe(VisibleOntology ontology, Taxonomy taxonomy) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("key", taxonomy.key());
        out.put("name", taxonomy.name());
        out.put("description", taxonomy.description());
        out.put("concepts", taxonomy.concepts().size());
        out.put("types", ontology.types().stream().filter(t -> t.properties().stream()
                .anyMatch(p -> taxonomy.key().equals(p.taxonomy()))).map(t -> t.key()).toList());
        return out;
    }

    private static <T> T found(Supplier<T> call) {
        try {
            return call.get();
        } catch (ObjectNotFoundException missing) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }
}
