package ai.octryx.capisco.messaging;

import ai.octryx.capisco.messaging.inbound.InboundAdapters;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import ai.octryx.capisco.workflow.extension.ExtensionNodeRunner;
import ai.octryx.capisco.workflow.extension.WorkflowExtensions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.net.URL;
import java.net.URLClassLoader;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class ModuleDiscoveryTest {

    ClassLoader fixture() {
        URL folder = getClass().getClassLoader().getResource("messaging-module-fixture/");
        assertNotNull(folder, "fixture folder on the test class path");
        return new URLClassLoader(new URL[]{folder}, getClass().getClassLoader());
    }

    /** A core node type, as the conversation nodes are. */
    static WorkflowNodeType coreNode(String id) {
        return new WorkflowNodeType() {
            @Override public String id() { return id; }
            @Override public String label() { return "Core " + id; }
            @Override public String description() { return ""; }

            @Override
            public List<SettingField> settings() {
                return List.of(SettingField.text("text", "Text", true), SettingField.text("missing", "Missing", false),
                        new SettingField("mode", "Mode", SettingField.Type.SELECT, false, List.of("a", "b"), "b", null));
            }

            @Override
            public Map<String, Object> execute(NodeCall call) {
                if (call.text("text").equals("boom")) throw new IllegalStateException("node failed");
                return Map.of("seen", call.settings(), "user", call.username());
            }
        };
    }

    @Test
    @DisplayName("Inbound adapters come from ServiceLoader; broken providers, invalid types and missing classes are left out")
    void inboundAdapters() {
        var adapters = new InboundAdapters(() -> null, fixture());
        assertEquals(Set.of("fixture-inbox"), adapters.all().keySet());
        assertTrue(new InboundAdapters(() -> null, getClass().getClassLoader()).all().isEmpty(),
                "nothing without a module on the class path");
    }

    @Test
    @DisplayName("Channels and workflow extensions are registered; a module cannot take a core node id")
    void channelsAndExtensions() {
        assertEquals(Set.of("echo"), new MessageChannels(() -> null, fixture()).ids());
        var extensions = new WorkflowExtensions(List.of(coreNode("conversation.add-message")), () -> null, fixture());
        assertEquals(List.of("conversation.add-message", "echo.send"), List.copyOf(extensions.nodeTypes().keySet()));
        assertEquals("Core conversation.add-message", extensions.node("conversation.add-message").orElseThrow().label());
        assertEquals(Set.of("message.received"), extensions.triggerTypes().keySet());
    }

    @Test
    @DisplayName("An extension node gets only its declared settings, with run variables filled in, and fails softly")
    void extensionNodeRun() {
        var extensions = new WorkflowExtensions(List.of(coreNode("core.echo")), () -> null, fixture());
        var runner = new ExtensionNodeRunner(extensions, null);
        Map<String, Object> vars = Map.of("input", Map.of("text", "${not.resolved.again}", "name", "Ada"));
        Map<String, Object> config = Map.of("text", "Hello ${input.name}", "extra", "${input.name}");
        var result = runner.run("n1", Map.of("extensionType", "core.echo"), config, vars,
                Map.of("username", "ada"));
        assertEquals(true, result.get("success"));
        assertEquals(Map.of("text", "Hello Ada", "mode", "b"), result.get("seen"), "undeclared settings are dropped");
        assertEquals("ada", result.get("user"));

        var typed = runner.run("n2", Map.of("extensionType", "core.echo"), Map.of("text", "${input.text}"), vars,
                Map.of());
        assertEquals("${not.resolved.again}", ((Map<?, ?>) typed.get("seen")).get("text"),
                "a value is filled in once, never interpreted again");

        var failed = runner.run("n3", Map.of("extensionType", "core.echo"), Map.of("text", "boom"), vars, Map.of());
        assertEquals(false, failed.get("success"));
        assertEquals("node failed", failed.get("error"));
        var unknown = runner.run("n4", Map.of("extensionType", "nope"), Map.of(), vars, Map.of());
        assertEquals(false, unknown.get("success"));
    }
}
