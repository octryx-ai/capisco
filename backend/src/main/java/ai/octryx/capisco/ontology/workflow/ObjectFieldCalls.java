package ai.octryx.capisco.ontology.workflow;

import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.ontology.OntologyOwners;
import ai.octryx.capisco.tenant.TenantContextService;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * What the record field nodes share: the object they name, the workspace they act in, the values they are given, and
 * whether a user is behind the run (their rights apply) or not (the workflow acts for its own workspace).
 */
@Component
public class ObjectFieldCalls {

    private final OntologyOwners owners;
    private final TenantContextService tenants;

    public ObjectFieldCalls(OntologyOwners owners, TenantContextService tenants) {
        this.owners = owners;
        this.tenants = tenants;
    }

    public String type(NodeCall call) {
        return required(call, "objectType");
    }

    public String id(NodeCall call) {
        return required(call, "objectId");
    }

    /** The node's setting, else the run variable of the same name (an object action or save passes both). */
    private static String required(NodeCall call, String name) {
        String value = call.text(name).strip();
        if (value.isEmpty() && call.variables().get(name) != null) value = String.valueOf(call.variables().get(name)).strip();
        if (value.isEmpty()) throw new IllegalArgumentException("Name the " + (name.equals("objectType") ? "object type" : "object id"));
        return value;
    }

    public boolean byUser(NodeCall call) {
        return call.username() != null && !"system".equals(call.username()) && tenants.getCurrentUsername() != null;
    }

    /** The workspace the run was started in, else the workflow's own. */
    public String workspace(NodeCall call) {
        Object started = call.variables().get("workspace");
        if (started != null && !String.valueOf(started).isBlank()) return String.valueOf(started);
        return owners.scopeOf(call.workspaceId()).key();
    }

    /** The values of the run variable {@code fields}, overridden by the node's lines of {@code field = value}. */
    public Map<String, Object> values(NodeCall call) {
        Map<String, Object> out = new LinkedHashMap<>();
        String from = call.text("valuesFrom").strip();
        Object passed = call.variables().get(from.isEmpty() ? "fields" : from);
        if (passed instanceof Map<?, ?> m) m.forEach((k, v) -> out.put(String.valueOf(k), v));
        for (String line : call.text("values").split("\\R")) {
            int eq = line.indexOf('=');
            if (eq <= 0) continue;
            out.put(line.substring(0, eq).strip(), line.substring(eq + 1).strip());
        }
        return out;
    }
}
