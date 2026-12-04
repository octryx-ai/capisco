package ai.octryx.capisco.tenant;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * What a tenant actually holds once inheritance is applied. A tenant that has no row for a property
 * takes the value of its parent, and that parent's parent, up to the root.
 */
public final class PropertyInheritance {

    /** One resolved value. */
    public record Resolved(long propertyId, String value, long fromId, String fromName, boolean own) {
    }

    /** A tenant as far as inheritance cares: who it is, who its parent is, what it holds. */
    public record Row(long id, String name, Long parentId, Map<Long, String> values) {
    }

    private PropertyInheritance() {
    }

    /** Resolves every property the tenant holds or inherits. */
    public static Map<Long, Resolved> resolve(long tenantId, Map<Long, Row> byId) {
        Map<Long, Resolved> out = new LinkedHashMap<>();
        Row start = byId.get(tenantId);
        if (start == null) {
            return out;
        }
        Row current = start;
        for (int steps = 0; steps <= byId.size(); steps++) {
            for (Map.Entry<Long, String> held : current.values().entrySet()) {
                // The first tenant walking up that holds the property wins;
                // whoever is above it is not asked any more.
                out.putIfAbsent(held.getKey(), new Resolved(held.getKey(), held.getValue(),
                        current.id(), current.name(), current.id() == tenantId));
            }
            if (current.parentId() == null) {
                return out;
            }
            Row parent = byId.get(current.parentId());
            if (parent == null) {
                return out; // points at nothing - not something to guess past
            }
            current = parent;
        }
        return out; // a cycle; the tree check elsewhere refuses to create one
    }
}
