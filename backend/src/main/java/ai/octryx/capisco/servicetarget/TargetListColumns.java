package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.ontology.runtime.ObjectListColumns;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * Service targets in object lists: per target {@code target.<key>.state} (running, paused, met, breached or met late),
 * {@code target.<key>.due} and {@code target.<key>.remaining} in working minutes.
 */
@Component
public class TargetListColumns implements ObjectListColumns {

    private final ServiceClocks clocks;

    public TargetListColumns(ServiceClocks clocks) {
        this.clocks = clocks;
    }

    @Override
    public Map<String, Map<String, Object>> columns(long workspaceId, List<String> typeKeys, Collection<String> ids) {
        Map<String, Map<String, Object>> out = new HashMap<>();
        for (ServiceClock c : clocks.clocks(workspaceId, typeKeys, ids)) {
            Map<String, Object> row = out.computeIfAbsent(c.getSubjectId(), k -> new LinkedHashMap<>());
            String prefix = "target." + c.getTargetKey() + ".";
            row.put(prefix + "state", state(c));
            row.put(prefix + "due", c.getDueAt() == null ? null : c.getDueAt().toString());
            row.put(prefix + "remaining", c.getState() == ClockState.MET ? null : clocks.remaining(c));
        }
        return out;
    }

    static String state(ServiceClock c) {
        if (c.getState() == ClockState.MET) return c.isBreached() ? "met-late" : "met";
        if (c.isBreached()) return "breached";
        return c.getState() == ClockState.PAUSED ? "paused" : "running";
    }
}
