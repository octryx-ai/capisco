package ai.octryx.capisco.ontology.runtime;

import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * Further columns of object lists from other parts of Capisco (service targets, say): for the listed objects of a
 * workspace, the extra values by object id and column name.
 */
public interface ObjectListColumns {

    Map<String, Map<String, Object>> columns(long workspaceId, List<String> typeKeys, Collection<String> ids);
}
