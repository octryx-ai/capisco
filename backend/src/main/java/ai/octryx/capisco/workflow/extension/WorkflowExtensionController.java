package ai.octryx.capisco.workflow.extension;

import ai.octryx.capisco.i18n.LabelTexts;
import ai.octryx.capisco.messaging.SettingFieldViews;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The extension node and trigger types for the workflow editor's palette and forms. */
@RestController
@RequestMapping("/api/workflow-extensions")
@PreAuthorize(ai.octryx.capisco.workspace.ownership.WorkspaceAccess.MAY_BUILD)
public class WorkflowExtensionController {

    private final WorkflowExtensions extensions;
    private final LabelTexts texts;

    public WorkflowExtensionController(WorkflowExtensions extensions, LabelTexts texts) {
        this.extensions = extensions;
        this.texts = texts;
    }

    @GetMapping("/nodes")
    public List<Map<String, Object>> nodes() {
        return extensions.nodeTypes().values().stream().map(n -> {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("id", n.id());
            out.put("label", texts.resolve(n.label()));
            out.put("description", texts.resolve(n.description()));
            out.put("settings", SettingFieldViews.of(n.settings(), texts));
            return out;
        }).toList();
    }

    @GetMapping("/triggers")
    public List<Map<String, Object>> triggers() {
        return extensions.triggerTypes().values().stream().map(t -> {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("id", t.id());
            out.put("label", texts.resolve(t.label()));
            out.put("description", texts.resolve(t.description()));
            out.put("payloadFields", t.payloadFields());
            return out;
        }).toList();
    }
}
