package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.ConnectorException;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.moduleapi.ModuleConfiguration;
import ai.octryx.capisco.connector.ConnectorContract.Definition;
import ai.octryx.capisco.connector.ConnectorContract.DefinitionRequest;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * Registered connectors (table connector_definition) travel with the staging export ({@code
 * modules/connectors/<name>.json}) like the rest of the configuration. What travels is the
 * registration only: the name of its service connection, never an address or a secret - those are
 * entered per environment in the service connection, which travels on its own (also without its
 * secret).
 */
@Component
public class ConnectorStagingConfiguration implements ModuleConfiguration {

    private static final ObjectMapper JSON = new ObjectMapper();
    private final ConnectorAdminService admin;

    public ConnectorStagingConfiguration(ConnectorAdminService admin) {
        this.admin = admin;
    }

    @Override
    public String configurationFolder() {
        return "connectors";
    }

    @Override
    public Map<String, Map<String, Object>> exportConfiguration() {
        var out = new TreeMap<String, Map<String, Object>>();
        for (var d : admin.definitions()) out.put(d.targetRef() + ".json", file(d));
        return out;
    }

    @Override
    public String applyConfiguration(String path, Map<String, Object> content, String actor, boolean publish) {
        if (path == null || !path.matches("[a-z][a-z0-9-]{0,62}\\.json")) return "skipped: not a connector file";
        String ref = path.substring(0, path.length() - 5);
        if (!ref.equals(content.get("targetRef"))) return "skipped: the file name and targetRef differ";
        Optional<Definition> existing = admin.definitions().stream().filter(d -> d.targetRef().equals(ref)).findFirst();
        if (existing.isPresent() && same(file(existing.get()), content, publish)) return "unchanged";
        boolean active = Boolean.TRUE.equals(content.get("active"));
        if (!publish) active = existing.map(Definition::active).orElse(false);
        var request = new DefinitionRequest(text(content.get("connector")), text(content.get("label")),
                text(content.get("serviceConnection")),
                JSON.convertValue(content.getOrDefault("operations", List.of()), new TypeReference<List<Map<String, Object>>>() {}),
                JSON.convertValue(content.getOrDefault("readRoles", List.of()), new TypeReference<List<String>>() {}),
                JSON.convertValue(content.getOrDefault("writeRoles", List.of()), new TypeReference<List<String>>() {}),
                active, existing.map(Definition::revision).orElse(0L));
        try {
            admin.save(ref, request, actor, text(content.get("uuid")));
            return existing.isPresent() ? "changed" : "created";
        } catch (ConnectorException e) {
            return "skipped: " + e.getMessage();
        }
    }

    static Map<String, Object> file(Definition d) {
        var m = new TreeMap<String, Object>();
        m.put("targetRef", d.targetRef());
        m.put("uuid", d.uuid());
        m.put("connector", d.connector());
        m.put("label", d.label());
        m.put("serviceConnection", d.serviceConnection());
        m.put("operations", JSON.convertValue(d.operations(), new TypeReference<List<Object>>() {}));
        m.put("readRoles", d.readRoles());
        m.put("writeRoles", d.writeRoles());
        m.put("active", d.active());
        return m;
    }

    private static boolean same(Map<String, Object> here, Map<String, Object> there, boolean publish) {
        JsonNode a = JSON.valueToTree(here);
        JsonNode b = JSON.valueToTree(there);
        if (!publish && a instanceof com.fasterxml.jackson.databind.node.ObjectNode oa
                && b instanceof com.fasterxml.jackson.databind.node.ObjectNode ob) {
            oa.remove("active");
            ob.remove("active");
        }
        return a.equals(b);
    }

    private static String text(Object o) {
        return o == null ? null : String.valueOf(o);
    }
}
