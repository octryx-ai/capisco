package ai.octryx.capisco.moduleapi.workflow;

import ai.octryx.capisco.moduleapi.messaging.SettingField;

import java.util.List;
import java.util.Map;

/**
 * A workflow node a module adds to the editor's palette, e.g. "send message". The editor renders {@link #settings()}
 * as the node form; the result map becomes the node's run variable.
 */
public interface WorkflowNodeType {

    /** Stable id stored in workflow graphs, e.g. {@code mail.send}: lowercase words separated by dots or dashes. */
    String id();

    String label();

    String description();

    List<SettingField> settings();

    /** Runs the node; an exception or a result with {@code success=false} and an {@code error} fails it. */
    Map<String, Object> execute(NodeCall call) throws Exception;
}
