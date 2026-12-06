package ai.octryx.capisco.ontology.runtime;

import java.util.List;
import java.util.Map;

/**
 * How a user left the explorer around one object: the relation steps taken, replayed through the runtime on reload so
 * tenant and access rules apply again, and where the cards were placed. Holds no object data beyond node ids.
 */
public record ExplorerLayout(int limit, List<Step> steps, Map<String, Position> positions) {

    /** One expansion: relation {@code relation} of node {@code from} ("type:id") in {@code direction}. */
    public record Step(String from, String relation, String direction) { }

    public record Position(double x, double y) { }

    public ExplorerLayout {
        steps = steps == null ? List.of() : List.copyOf(steps);
        positions = positions == null ? Map.of() : Map.copyOf(positions);
    }
}
