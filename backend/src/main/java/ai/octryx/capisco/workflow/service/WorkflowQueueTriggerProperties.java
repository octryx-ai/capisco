package ai.octryx.capisco.workflow.service;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Configuration of the queue triggers: incoming messages start workflows
 * (app.workflow.queue-triggers.*). Disabled by default.
 */
@Component("workflowQueueTriggerProperties")
@ConfigurationProperties(prefix = "app.workflow.queue-triggers")
public class WorkflowQueueTriggerProperties {

    private final Kafka kafka = new Kafka();
    private final Activemq activemq = new Activemq();

    public Kafka getKafka() {
        return kafka;
    }

    public Activemq getActivemq() {
        return activemq;
    }

    public static class Kafka {
        private boolean enabled = false;
        private String groupId = "capisco-workflow-triggers";
        /** Mapping "topic=workflowName,topic2=workflow2". */
        private String mappings = "";

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public String getGroupId() { return groupId; }
        public void setGroupId(String groupId) { this.groupId = groupId; }
        public String getMappings() { return mappings; }
        public void setMappings(String mappings) { this.mappings = mappings; }

        public Map<String, String> mappingTable() {
            Map<String, String> table = new LinkedHashMap<>();
            Arrays.stream(mappings.split(",")).forEach(pair -> {
                String[] parts = pair.split("=");
                if (parts.length == 2 && !parts[0].isBlank()) {
                    table.put(parts[0].trim(), parts[1].trim());
                }
            });
            return table;
        }

        /** Topics for the listener (SpEL in @KafkaListener). */
        public String[] topics() {
            return mappingTable().keySet().toArray(new String[0]);
        }
    }

    public static class Activemq {
        private boolean enabled = false;
        /** Inbound queue; every message starts the configured workflow. */
        private String queue = "workflow-in";
        private String workflow = "";

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public String getQueue() { return queue; }
        public void setQueue(String queue) { this.queue = queue; }
        public String getWorkflow() { return workflow; }
        public void setWorkflow(String workflow) { this.workflow = workflow; }
    }
}
