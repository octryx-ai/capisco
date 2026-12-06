package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetAccessGuard;
import ai.octryx.capisco.ontology.OntologyDatasets;
import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.OntologyOwners;
import ai.octryx.capisco.ontology.OntologyScope;
import ai.octryx.capisco.ontology.OntologyVersionService;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.workspace.AppWorkspaceService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Resolves the published ontology of a workspace (its own, or the Global one assigned to it) for the signed-in user,
 * keeping only what they may read.
 */
@Service
public class OntologyRuntime {

    private final OntologyVersionService versions;
    private final OntologyOwners owners;
    private final OntologyDatasets datasets;
    private final DatasetAccessGuard access;
    private final AppWorkspaceService workspaces;

    public OntologyRuntime(OntologyVersionService versions, OntologyOwners owners, OntologyDatasets datasets,
                           DatasetAccessGuard access, AppWorkspaceService workspaces) {
        this.versions = versions;
        this.owners = owners;
        this.datasets = datasets;
        this.access = access;
        this.workspaces = workspaces;
    }

    /**
     * The published ontology of the named workspace: its own, or the Global one assigned to it. The workspace must be
     * open to the caller; without a workspace, or for one that has none, the ontology is empty.
     */
    public VisibleOntology visible(String workspace) {
        if (workspace == null || workspace.isBlank()) return empty(workspace);
        requireWorkspaceVisible(workspace);
        OntologyScope scope = ontologyOf(workspace);
        if (scope == null) return empty(workspace);
        Long owner = scope.workspaceId();
        return filter(workspace, versions.published(scope).accepted(), name -> datasets.find(name, owner),
                id -> access.allowed(id, DatasetAccessGuard.Need.READ));
    }

    private static VisibleOntology empty(String workspace) {
        return new VisibleOntology(workspace, List.of(), List.of(), List.of(), Map.of());
    }

    /** The scope of the ontology a workspace uses; null when the workspace is unknown. */
    private OntologyScope ontologyOf(String workspace) {
        try {
            return owners.runtimeScope(owners.scope(workspace)).orElse(null);
        } catch (IllegalArgumentException unknown) {
            return null;
        }
    }

    private static String username() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) throw new AccessDeniedException("Not signed in.");
        return auth.getName();
    }

    private static Set<String> roles() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) throw new AccessDeniedException("Not signed in.");
        return auth.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                .map(r -> r.startsWith("ROLE_") ? r.substring(5) : r).collect(Collectors.toSet());
    }

    /**
     * Pure: a type needs its readable dataset (an abstract type a visible subtype), a relation both types (and its
     * link dataset), an event its type; taxonomies always come along.
     */
    static VisibleOntology filter(String workspace, OntologyModel model, Function<String, Optional<DatasetRef>> lookup,
                                  Function<Long, Boolean> readable) {
        Map<String, DatasetRef> granted = new HashMap<>();
        Function<String, Boolean> grant = key -> {
            if (key == null) return false;
            if (granted.containsKey(key)) return true;
            Optional<DatasetRef> ref = lookup.apply(key);
            if (ref.isEmpty() || !Boolean.TRUE.equals(readable.apply(ref.get().id()))) return false;
            granted.put(key, ref.get());
            return true;
        };
        Set<String> typeKeys = new HashSet<>();
        model.objectTypes().stream().filter(t -> !t.abstractType() && grant.apply(t.datasetKey())).forEach(t -> typeKeys.add(t.key()));
        for (boolean grew = true; grew; ) {
            grew = false;
            for (Specialization s : model.specializations()) {
                boolean superAbstract = model.type(s.superType()).map(ObjectType::abstractType).orElse(false);
                if (superAbstract && typeKeys.contains(s.subType())) grew |= typeKeys.add(s.superType());
            }
        }
        List<ObjectType> types = model.objectTypes().stream().filter(t -> typeKeys.contains(t.key())).toList();
        List<RelationType> relations = model.relations().stream()
                .filter(r -> typeKeys.contains(r.sourceType()) && typeKeys.contains(r.targetType()))
                .filter(r -> !r.manyToMany() || grant.apply(r.linkDatasetKey())).toList();
        List<TimeEvent> events = model.timeEvents().stream()
                .filter(e -> typeKeys.contains(e.objectType()) && grant.apply(e.datasetKey())).toList();
        List<Specialization> links = model.specializations().stream()
                .filter(s -> typeKeys.contains(s.subType()) && typeKeys.contains(s.superType())).toList();
        return new VisibleOntology(workspace, types, relations, events, Map.copyOf(granted), model.taxonomies(), links);
    }

    /** Administrators see every workspace; others the workspaces their roles open (as the workspace switcher does). */
    void requireWorkspaceVisible(String workspace) {
        Set<String> roles = roles();
        boolean visible = roles.contains("ADMIN") || workspaces.mine(roles, username()).stream()
                .anyMatch(w -> workspace.equals(w.get("key")));
        if (!visible) throw new AccessDeniedException("This workspace is not open to you.");
    }
}
